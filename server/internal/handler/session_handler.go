package handler

import (
	"github.com/gin-gonic/gin"

	"redrock-chat-server/internal/dto"
	"redrock-chat-server/internal/service"
	"redrock-chat-server/pkg/response"
)

// SessionHandler 会话相关 handler
type SessionHandler struct {
	sessionSvc *service.SessionService
}

func NewSessionHandler(sessionSvc *service.SessionService) *SessionHandler {
	return &SessionHandler{sessionSvc: sessionSvc}
}

// ListSessions GET /api/v1/sessions —— 会话列表（鉴权）
func (h *SessionHandler) ListSessions(c *gin.Context) {
	userID := c.GetInt64("user_id")
	result, err := h.sessionSvc.ListSessions(userID)
	if err != nil {
		response.InternalError(c, "查询失败: "+err.Error())
		return
	}
	response.Success(c, result)
}

// CreateSession POST /api/v1/sessions —— 创建会话（鉴权）
func (h *SessionHandler) CreateSession(c *gin.Context) {
	userID := c.GetInt64("user_id")
	var req dto.CreateSessionRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, response.CodeBadRequest, "参数错误: "+err.Error())
		return
	}
	if req.Type != 1 && req.Type != 2 {
		response.Fail(c, response.CodeBadRequest, "type 必须为 1(私聊) 或 2(群聊)")
		return
	}
	if req.Type == 1 && req.UserID == 0 {
		response.Fail(c, response.CodeBadRequest, "私聊需要提供 user_id")
		return
	}
	if req.Type == 2 && req.Name == "" {
		response.Fail(c, response.CodeBadRequest, "群聊需要提供 name")
		return
	}

	result, err := h.sessionSvc.CreateSession(userID, req)
	if err != nil {
		response.InternalError(c, "创建会话失败: "+err.Error())
		return
	}
	response.Success(c, result)
}
