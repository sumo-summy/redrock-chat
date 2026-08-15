package repository

import (
	"time"

	"gorm.io/gorm"

	"redrock-chat-server/internal/model"
)

// UserRepository 用户数据访问
type UserRepository struct{ DB *gorm.DB }

func (r *UserRepository) FindBySSOUID(ssoUID string) (*model.User, error) {
	var u model.User
	err := r.DB.Where("sso_uid = ?", ssoUID).First(&u).Error
	return &u, err
}

func (r *UserRepository) FindByID(id int64) (*model.User, error) {
	var u model.User
	err := r.DB.First(&u, id).Error
	return &u, err
}

// Upsert 首次登录自动建号，已存在则更新
func (r *UserRepository) Upsert(ssoUID, name, avatar, email string) (*model.User, error) {
	var u model.User
	result := r.DB.Where("sso_uid = ?", ssoUID).First(&u)
	if result.Error == gorm.ErrRecordNotFound {
		// 首次登录，自动创建
		u = model.User{
			SSOUID: ssoUID,
			Name:   name,
			Avatar: avatar,
			Email:  email,
		}
		if err := r.DB.Create(&u).Error; err != nil {
			return nil, err
		}
		return &u, nil
	}
	if result.Error != nil {
		return nil, result.Error
	}
	// 已存在，更新昵称和头像
	u.Name = name
	u.Avatar = avatar
	u.Email = email
	r.DB.Save(&u)
	return &u, nil
}

// SearchMembers 搜索成员（姓名模糊 + 职务筛选）
func (r *UserRepository) SearchMembers(keyword, position string, page, pageSize int) ([]model.User, int64, error) {
	var users []model.User
	var total int64

	query := r.DB.Model(&model.User{})
	if keyword != "" {
		query = query.Where("name LIKE ?", "%"+keyword+"%")
	}
	if position != "" && position != "全部" {
		query = query.Where("position = ?", position)
	}
	query.Count(&total)
	err := query.Offset((page - 1) * pageSize).Limit(pageSize).Find(&users).Error
	return users, total, err
}

// ===== 会话相关 =====

type SessionRepository struct{ DB *gorm.DB }

// FindOrCreatePrivateSession 私聊已存在则直接返回，不重复建
func (r *SessionRepository) FindOrCreatePrivateSession(userA, userB int64) (*model.Session, error) {
	// 查找两人之间的私聊会话
	var session model.Session
	err := r.DB.Where("type = 1 AND id IN (?)",
		r.DB.Model(&model.SessionMember{}).Select("session_id").Where("user_id = ?", userA),
	).Where("id IN (?)",
		r.DB.Model(&model.SessionMember{}).Select("session_id").Where("user_id = ?", userB),
	).First(&session).Error

	if err == nil {
		return &session, nil
	}
	if err != gorm.ErrRecordNotFound {
		return nil, err
	}

	// 不存在则创建
	now := time.Now().UnixMilli()
	session = model.Session{
		Type:      1,
		CreatorID: userA,
		LastTime:  now,
	}
	if err := r.DB.Create(&session).Error; err != nil {
		return nil, err
	}
	// 添加两个成员
	r.DB.Create(&model.SessionMember{SessionID: session.ID, UserID: userA, Role: 0, JoinedAt: now})
	r.DB.Create(&model.SessionMember{SessionID: session.ID, UserID: userB, Role: 0, JoinedAt: now})
	return &session, nil
}

// CreateGroupSession 创建群聊
func (r *SessionRepository) CreateGroupSession(name string, creatorID int64, memberIDs []int64) (*model.Session, error) {
	now := time.Now().UnixMilli()
	session := model.Session{
		Type:      2,
		Name:      name,
		CreatorID: creatorID,
		LastTime:  now,
	}
	if err := r.DB.Create(&session).Error; err != nil {
		return nil, err
	}
	// 创建者为群主
	r.DB.Create(&model.SessionMember{SessionID: session.ID, UserID: creatorID, Role: 1, JoinedAt: now})
	// 添加初始成员
	for _, mid := range memberIDs {
		if mid == creatorID {
			continue
		}
		r.DB.Create(&model.SessionMember{SessionID: session.ID, UserID: mid, Role: 0, JoinedAt: now})
	}
	return &session, nil
}

// ListSessionsByUserID 获取用户参与的所有会话
func (r *SessionRepository) ListSessionsByUserID(userID int64) ([]model.Session, error) {
	var sessions []model.Session
	err := r.DB.Where("id IN (?)",
		r.DB.Model(&model.SessionMember{}).Select("session_id").Where("user_id = ?", userID),
	).Order("last_time DESC").Find(&sessions).Error
	return sessions, err
}

// FindSessionByID 按 ID 查会话
func (r *SessionRepository) FindSessionByID(id int64) (*model.Session, error) {
	var s model.Session
	err := r.DB.First(&s, id).Error
	return &s, err
}

// ===== 消息相关 =====

type MessageRepository struct{ DB *gorm.DB }

func (r *MessageRepository) Create(sessionID, senderID int64, senderName, content string) (*model.Message, error) {
	msg := model.Message{
		SessionID:  sessionID,
		SenderID:   senderID,
		SenderName: senderName,
		Type:       1,
		Content:    content,
		CreatedAt:  time.Now().UnixMilli(),
	}
	if err := r.DB.Create(&msg).Error; err != nil {
		return nil, err
	}
	// 更新会话最后消息
	r.DB.Model(&model.Session{}).Where("id = ?", sessionID).
		Updates(map[string]interface{}{"last_msg": content, "last_time": msg.CreatedAt})
	return &msg, nil
}

func (r *MessageRepository) ListBySessionID(sessionID int64, page, pageSize int, beforeID int64) ([]model.Message, int64, error) {
	var msgs []model.Message
	var total int64

	query := r.DB.Model(&model.Message{}).Where("session_id = ?", sessionID)
	if beforeID > 0 {
		query = query.Where("id < ?", beforeID)
	}
	query.Count(&total)
	err := query.Order("created_at ASC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&msgs).Error
	return msgs, total, err
}

// ===== 文档相关 =====

type DocumentRepository struct{ DB *gorm.DB }

func (r *DocumentRepository) Search(keyword string, page, pageSize int) ([]model.Document, int64, error) {
	var docs []model.Document
	var total int64

	query := r.DB.Model(&model.Document{})
	if keyword != "" {
		query = query.Where("title LIKE ?", "%"+keyword+"%")
	}
	query.Count(&total)
	err := query.Offset((page - 1) * pageSize).Limit(pageSize).Find(&docs).Error
	return docs, total, err
}

func (r *DocumentRepository) FindByID(id string) (*model.Document, error) {
	var d model.Document
	err := r.DB.First(&d, "id = ?", id).Error
	return &d, err
}
