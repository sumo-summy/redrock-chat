package model

import "time"

// User 用户表 —— 对应 API 文档 UserInfo
type User struct {
	ID         int64     `gorm:"primaryKey;autoIncrement" json:"id"`
	SSOUID     string    `gorm:"column:sso_uid;uniqueIndex;size:128;not null;default:''" json:"-"` // SSO 返回的唯一标识
	Name       string    `gorm:"size:64;not null;default:''" json:"name"`
	Avatar     string    `gorm:"size:512;not null;default:''" json:"avatar"`
	Department string    `gorm:"size:128;not null;default:''" json:"department"`
	Position   string    `gorm:"size:64;not null;default:''" json:"position"` // 站长/部长/部员
	Email      string    `gorm:"size:128;not null;default:''" json:"email"`
	CreatedAt  time.Time `json:"created_at"`
	UpdatedAt  time.Time `json:"updated_at"`
}

func (User) TableName() string { return "users" }

// Session 会话表 —— 对应 API 文档 SessionInfo
type Session struct {
	ID        int64     `gorm:"primaryKey;autoIncrement" json:"id"`
	Type      int       `gorm:"not null;default:1" json:"type"` // 1=私聊 2=群聊
	Name      string    `gorm:"size:128;not null;default:''" json:"name"`
	Avatar    string    `gorm:"size:512;not null;default:''" json:"avatar"`
	Subtitle  string    `gorm:"size:256;not null;default:''" json:"subtitle"`
	CreatorID int64     `gorm:"not null;default:0" json:"-"`
	LastMsg   string    `gorm:"type:text" json:"last_msg"`
	LastTime  int64     `gorm:"not null;default:0" json:"last_time"` // 毫秒时间戳
	CreatedAt time.Time `json:"-"`
	UpdatedAt time.Time `json:"-"`
}

func (Session) TableName() string { return "sessions" }

// SessionMember 会话成员关联表
type SessionMember struct {
	SessionID int64 `gorm:"primaryKey" json:"session_id"`
	UserID    int64 `gorm:"primaryKey" json:"user_id"`
	Role      int   `gorm:"not null;default:0" json:"role"` // 0=普通成员 1=群主
	JoinedAt  int64 `gorm:"not null;default:0" json:"joined_at"`
}

func (SessionMember) TableName() string { return "session_members" }

// Message 消息表 —— 对应 API 文档 Message
type Message struct {
	ID         int64  `gorm:"primaryKey;autoIncrement" json:"id"`
	SessionID  int64  `gorm:"index;not null" json:"session_id"`
	SenderID   int64  `gorm:"not null" json:"sender_id"`
	SenderName string `gorm:"size:64;not null;default:''" json:"sender_name"`
	Type       int    `gorm:"not null;default:1" json:"type"` // 1=text
	Content    string `gorm:"type:text" json:"content"`
	CreatedAt  int64  `gorm:"not null;default:0" json:"created_at"` // 毫秒时间戳
}

func (Message) TableName() string { return "messages" }

// Document 文档表 —— 对应 API 文档 DocSummary / DocDetail
type Document struct {
	ID        string    `gorm:"primaryKey;size:64" json:"id"`
	Title     string    `gorm:"size:256;not null;default:''" json:"title"`
	Creator   string    `gorm:"size:64;not null;default:''" json:"creator"`
	Content   string    `gorm:"type:longtext" json:"content"`
	UpdatedAt int64     `gorm:"not null;default:0" json:"updated_at"` // 毫秒时间戳
	CreatedAt time.Time `json:"-"`
}

func (Document) TableName() string { return "documents" }
