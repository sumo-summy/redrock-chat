package dto

// Response 统一响应格式 —— 对应 API 文档 {code, msg, data}
type Response struct {
	Code int         `json:"code"`
	Msg  string      `json:"msg"`
	Data interface{} `json:"data"`
}

// ===== 认证相关 =====

// LoginRequest POST /api/v1/auth/login
type LoginRequest struct {
	Code        string `json:"code"`         // SSO 授权码
	RedirectURI string `json:"redirect_uri"` // 可选
}

// LoginResponse login 响应的 data 字段
type LoginResponse struct {
	Token  string    `json:"token"`         // 业务 JWT
	User   UserInfo  `json:"user"`
	OpenIM *OpenIM   `json:"openim,omitempty"` // 可选，未配置 OpenIM 时不返回
}

// UserInfo 用户信息（对应 /me 和 /members/:id 的 data）
type UserInfo struct {
	ID         int64  `json:"id"`
	Name       string `json:"name"`
	Avatar     string `json:"avatar"`
	Department string `json:"department"`
	Position   string `json:"position"`
	Email      string `json:"email"`
}

// OpenIM OpenIM 连接凭证
type OpenIM struct {
	UserID  string `json:"user_id"`
	Token   string `json:"token"`
	APIAddr string `json:"api_addr"`
	WSAddr  string `json:"ws_addr"`
}

// ===== 通讯录相关 =====

// MemberListQuery GET /api/v1/members
type MemberListQuery struct {
	Keyword  string `form:"keyword"`
	Position string `form:"position"`
	Page     int    `form:"page,default=1"`
	PageSize int    `form:"page_size,default=20"`
}

// MemberListResponse 成员列表响应
type MemberListResponse struct {
	Total  int        `json:"total"`
	Items  []UserInfo `json:"items"`
}

// ===== 会话相关 =====

// SessionInfo 会话信息
type SessionInfo struct {
	ID       int64  `json:"id"`
	Type     int    `json:"type"`     // 1=私聊 2=群聊
	Name     string `json:"name"`
	Avatar   string `json:"avatar"`
	Subtitle string `json:"subtitle"`
	LastMsg  string `json:"last_msg"`
	LastTime int64  `json:"last_time"` // 毫秒时间戳
	Unread   int    `json:"unread"`
	Mute     bool   `json:"mute"`
}

// CreateSessionRequest POST /api/v1/sessions
type CreateSessionRequest struct {
	Type      int     `json:"type"`               // 1=私聊 2=群聊
	UserID    int64   `json:"user_id"`            // 私聊时对方 ID
	Name      string  `json:"name"`               // 群聊名称
	MemberIDs []int64 `json:"member_ids"`         // 群聊初始成员
}

// SessionListResponse 会话列表响应
type SessionListResponse struct {
	Items []SessionInfo `json:"items"`
}

// ===== 消息相关 =====

// MessageListQuery GET /api/v1/sessions/:id/messages
type MessageListQuery struct {
	Page     int   `form:"page,default=1"`
	PageSize int   `form:"page_size,default=20"`
	BeforeID int64 `form:"before_id,default=0"` // 往前翻页
}

// MessageInfo 消息信息
type MessageInfo struct {
	ID         int64  `json:"id"`
	SessionID  int64  `json:"session_id"`
	SenderID   int64  `json:"sender_id"`
	SenderName string `json:"sender_name"`
	Type       int    `json:"type"` // 1=text
	Content    string `json:"content"`
	CreatedAt  int64  `json:"created_at"` // 毫秒时间戳
}

// MessageListResponse 消息列表响应
type MessageListResponse struct {
	Total int           `json:"total"`
	Items []MessageInfo `json:"items"`
}

// SendMessageRequest POST /api/v1/sessions/:id/messages
type SendMessageRequest struct {
	Type    int    `json:"type"`    // 1=text
	Content string `json:"content"`
}

// ===== 文档相关 =====

// DocumentListQuery GET /api/v1/documents
type DocumentListQuery struct {
	Keyword  string `form:"keyword"`
	Page     int    `form:"page,default=1"`
	PageSize int    `form:"page_size,default=20"`
}

// DocSummary 文档摘要
type DocSummary struct {
	ID        string `json:"id"`
	Title     string `json:"title"`
	Creator   string `json:"creator"`
	UpdatedAt int64  `json:"updated_at"` // 毫秒时间戳
}

// DocDetail 文档详情
type DocDetail struct {
	DocSummary
	Content string `json:"content"`
}

// DocumentListResponse 文档列表响应
type DocumentListResponse struct {
	Total int          `json:"total"`
	Items []DocSummary `json:"items"`
}
