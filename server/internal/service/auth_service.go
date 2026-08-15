package service

import (
	"fmt"

	"gorm.io/gorm"

	"redrock-chat-server/internal/config"
	"redrock-chat-server/internal/dto"
	"redrock-chat-server/internal/model"
	"redrock-chat-server/internal/repository"
	"redrock-chat-server/pkg/jwt"
)

// AuthService 认证业务逻辑
type AuthService struct {
	cfg      *config.Config
	userRepo *repository.UserRepository
	sso      *SSOService
	openIM   *OpenIMService
}

func NewAuthService(db *gorm.DB, cfg *config.Config) *AuthService {
	return &AuthService{
		cfg:      cfg,
		userRepo: &repository.UserRepository{DB: db},
		sso:      NewSSOService(&cfg.SSO),
		openIM:   NewOpenIMService(&cfg.OpenIM),
	}
}

// Login SSO 授权码登录
// 流程: code → SSO 换 access_token → SSO 取用户信息 → 本地 upsert user → 签发 JWT → 签发 OpenIM token
func (s *AuthService) Login(code, redirectURI string) (*dto.LoginResponse, error) {
	if redirectURI == "" {
		redirectURI = s.cfg.SSO.RedirectURI
	}

	// 1. 用 code 换 access_token
	accessToken, err := s.sso.ExchangeCode(code, redirectURI)
	if err != nil {
		return nil, fmt.Errorf("授权码换取 token 失败: %w", err)
	}

	// 2. 用 access_token 获取用户信息
	ssoUser, err := s.sso.GetUserInfo(accessToken)
	if err != nil {
		return nil, fmt.Errorf("获取用户信息失败: %w", err)
	}

	// 3. 本地 upsert 用户
	user, err := s.userRepo.Upsert(ssoUser.UID, ssoUser.Name, ssoUser.Avatar, ssoUser.Email)
	if err != nil {
		return nil, fmt.Errorf("用户创建/更新失败: %w", err)
	}

	// 4. 签发业务 JWT
	jwtToken, err := jwt.GenerateToken(s.cfg.JWT.Secret, s.cfg.JWT.ExpireHours, user.ID, user.Name)
	if err != nil {
		return nil, fmt.Errorf("JWT 签发失败: %w", err)
	}

	// 5. 签发 OpenIM token（如果启用了 OpenIM）
	var openimCreds *dto.OpenIM
	if s.cfg.OpenIM.Enabled {
		openimUserID := GenerateUserID(ssoUser.UID)
		openimCreds, err = s.openIM.GetUserToken(openimUserID)
		if err != nil {
			// OpenIM 签发失败不阻断登录，前端走 HTTP 兜底
			openimCreds = nil
		}
	}

	// 6. 组装响应
	return &dto.LoginResponse{
		Token: jwtToken,
		User: dto.UserInfo{
			ID:         user.ID,
			Name:       user.Name,
			Avatar:     user.Avatar,
			Department: user.Department,
			Position:   user.Position,
			Email:      user.Email,
		},
		OpenIM: openimCreds,
	}, nil
}

// GetMe 获取当前登录用户信息
func (s *AuthService) GetMe(userID int64) (*dto.UserInfo, error) {
	user, err := s.userRepo.FindByID(userID)
	if err != nil {
		return nil, fmt.Errorf("用户不存在: %w", err)
	}
	return &dto.UserInfo{
		ID:         user.ID,
		Name:       user.Name,
		Avatar:     user.Avatar,
		Department: user.Department,
		Position:   user.Position,
		Email:      user.Email,
	}, nil
}

// Logout 退出登录（第一版不做 Redis 黑名单，前端清 token 即可）
func (s *AuthService) Logout(userID int64) error {
	// TODO: 如果有 Redis，可以把 token 加入黑名单
	return nil
}

// ContactService 通讯录业务逻辑
type ContactService struct {
	userRepo *repository.UserRepository
}

func NewContactService(db *gorm.DB) *ContactService {
	return &ContactService{userRepo: &repository.UserRepository{DB: db}}
}

func (s *ContactService) ListMembers(query dto.MemberListQuery) (*dto.MemberListResponse, error) {
	users, total, err := s.userRepo.SearchMembers(query.Keyword, query.Position, query.Page, query.PageSize)
	if err != nil {
		return nil, err
	}
	items := make([]dto.UserInfo, 0, len(users))
	for _, u := range users {
		items = append(items, toUserInfo(&u))
	}
	return &dto.MemberListResponse{Total: int(total), Items: items}, nil
}

func (s *ContactService) GetMember(id int64) (*dto.UserInfo, error) {
	user, err := s.userRepo.FindByID(id)
	if err != nil {
		return nil, err
	}
	info := toUserInfo(user)
	return &info, nil
}

func toUserInfo(u *model.User) dto.UserInfo {
	return dto.UserInfo{
		ID:         u.ID,
		Name:       u.Name,
		Avatar:     u.Avatar,
		Department: u.Department,
		Position:   u.Position,
		Email:      u.Email,
	}
}

// SessionService 会话业务逻辑
type SessionService struct {
	sessionRepo *repository.SessionRepository
	userRepo    *repository.UserRepository
}

func NewSessionService(db *gorm.DB) *SessionService {
	return &SessionService{
		sessionRepo: &repository.SessionRepository{DB: db},
		userRepo:    &repository.UserRepository{DB: db},
	}
}

func (s *SessionService) ListSessions(userID int64) (*dto.SessionListResponse, error) {
	sessions, err := s.sessionRepo.ListSessionsByUserID(userID)
	if err != nil {
		return nil, err
	}
	items := make([]dto.SessionInfo, 0, len(sessions))
	for _, sess := range sessions {
		items = append(items, s.toSessionInfo(&sess))
	}
	return &dto.SessionListResponse{Items: items}, nil
}

func (s *SessionService) CreateSession(userID int64, req dto.CreateSessionRequest) (*dto.SessionInfo, error) {
	var session *model.Session
	var err error

	if req.Type == 1 {
		// 私聊
		session, err = s.sessionRepo.FindOrCreatePrivateSession(userID, req.UserID)
	} else {
		// 群聊
		session, err = s.sessionRepo.CreateGroupSession(req.Name, userID, req.MemberIDs)
	}
	if err != nil {
		return nil, err
	}
	info := s.toSessionInfo(session)
	return &info, nil
}

func (s *SessionService) toSessionInfo(sess *model.Session) dto.SessionInfo {
	name := sess.Name
	avatar := sess.Avatar
	subtitle := sess.Subtitle

	// 私聊会话需要拿对方信息
	if sess.Type == 1 {
		var otherID int64
		s.sessionRepo.DB.Model(&model.SessionMember{}).
			Where("session_id = ? AND user_id != ?", sess.ID, sess.CreatorID).
			Limit(1).Pluck("user_id", &otherID)
		if otherID > 0 {
			other, _ := s.userRepo.FindByID(otherID)
			if other != nil {
				name = other.Name
				avatar = other.Avatar
				subtitle = other.Department + " · " + other.Position
			}
		}
	}

	return dto.SessionInfo{
		ID:       sess.ID,
		Type:     sess.Type,
		Name:     name,
		Avatar:   avatar,
		Subtitle: subtitle,
		LastMsg:  sess.LastMsg,
		LastTime: sess.LastTime,
		Unread:   0,
		Mute:     false,
	}
}

// MessageService 消息业务逻辑
type MessageService struct {
	msgRepo     *repository.MessageRepository
	sessionRepo *repository.SessionRepository
	userRepo    *repository.UserRepository
}

func NewMessageService(db *gorm.DB) *MessageService {
	return &MessageService{
		msgRepo:     &repository.MessageRepository{DB: db},
		sessionRepo: &repository.SessionRepository{DB: db},
		userRepo:    &repository.UserRepository{DB: db},
	}
}

func (s *MessageService) ListMessages(sessionID int64, query dto.MessageListQuery) (*dto.MessageListResponse, error) {
	msgs, total, err := s.msgRepo.ListBySessionID(sessionID, query.Page, query.PageSize, query.BeforeID)
	if err != nil {
		return nil, err
	}
	items := make([]dto.MessageInfo, 0, len(msgs))
	for _, m := range msgs {
		items = append(items, dto.MessageInfo{
			ID:         m.ID,
			SessionID:  m.SessionID,
			SenderID:   m.SenderID,
			SenderName: m.SenderName,
			Type:       m.Type,
			Content:    m.Content,
			CreatedAt:  m.CreatedAt,
		})
	}
	return &dto.MessageListResponse{Total: int(total), Items: items}, nil
}

func (s *MessageService) SendMessage(sessionID, senderID int64, senderName, content string) (*dto.MessageInfo, error) {
	msg, err := s.msgRepo.Create(sessionID, senderID, senderName, content)
	if err != nil {
		return nil, err
	}
	return &dto.MessageInfo{
		ID:         msg.ID,
		SessionID:  msg.SessionID,
		SenderID:   msg.SenderID,
		SenderName: msg.SenderName,
		Type:       msg.Type,
		Content:    msg.Content,
		CreatedAt:  msg.CreatedAt,
	}, nil
}

// DocService 文档业务逻辑
type DocService struct {
	docRepo *repository.DocumentRepository
}

func NewDocService(db *gorm.DB) *DocService {
	return &DocService{docRepo: &repository.DocumentRepository{DB: db}}
}

func (s *DocService) ListDocuments(query dto.DocumentListQuery) (*dto.DocumentListResponse, error) {
	docs, total, err := s.docRepo.Search(query.Keyword, query.Page, query.PageSize)
	if err != nil {
		return nil, err
	}
	items := make([]dto.DocSummary, 0, len(docs))
	for _, d := range docs {
		items = append(items, dto.DocSummary{
			ID:        d.ID,
			Title:     d.Title,
			Creator:   d.Creator,
			UpdatedAt: d.UpdatedAt,
		})
	}
	return &dto.DocumentListResponse{Total: int(total), Items: items}, nil
}

func (s *DocService) GetDocument(id string) (*dto.DocDetail, error) {
	doc, err := s.docRepo.FindByID(id)
	if err != nil {
		return nil, err
	}
	return &dto.DocDetail{
		DocSummary: dto.DocSummary{
			ID:        doc.ID,
			Title:     doc.Title,
			Creator:   doc.Creator,
			UpdatedAt: doc.UpdatedAt,
		},
		Content: doc.Content,
	}, nil
}
