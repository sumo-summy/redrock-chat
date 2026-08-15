package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"redrock-chat-server/internal/dto"
	"redrock-chat-server/internal/service"
	"redrock-chat-server/pkg/response"
)

// MessageHandler 消息相关 handler
type MessageHandler struct {
	msgSvc *service.MessageService
}

func NewMessageHandler(msgSvc *service.MessageService) *MessageHandler {
	return &MessageHandler{msgSvc: msgSvc}
}

// ListMessages GET /api/v1/sessions/:id/messages —— 历史消息（鉴权，分页）
func (h *MessageHandler) ListMessages(c *gin.Context) {
	sessionID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, response.CodeBadRequest, "无效的会话 ID")
		return
	}

	var query dto.MessageListQuery
	if err := c.ShouldBindQuery(&query); err != nil {
		response.Fail(c, response.CodeBadRequest, "参数错误")
		return
	}
	if query.Page <= 0 {
		query.Page = 1
	}
	if query.PageSize <= 0 || query.PageSize > 100 {
		query.PageSize = 20
	}

	result, err := h.msgSvc.ListMessages(sessionID, query)
	if err != nil {
		response.InternalError(c, "查询失败: "+err.Error())
		return
	}
	response.Success(c, result)
}

// SendMessage POST /api/v1/sessions/:id/messages —— 发送文本消息（鉴权）
func (h *MessageHandler) SendMessage(c *gin.Context) {
	sessionID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, response.CodeBadRequest, "无效的会话 ID")
		return
	}

	userID := c.GetInt64("user_id")
	userName := c.GetString("user_name")

	var req dto.SendMessageRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, response.CodeBadRequest, "参数错误: "+err.Error())
		return
	}
	if req.Type != 1 {
		response.Fail(c, response.CodeBadRequest, "第一版仅支持 type=1 (文本消息)")
		return
	}
	if req.Content == "" {
		response.Fail(c, response.CodeBadRequest, "content 不能为空")
		return
	}

	result, err := h.msgSvc.SendMessage(sessionID, userID, userName, req.Content)
	if err != nil {
		response.InternalError(c, "发送失败: "+err.Error())
		return
	}
	response.Success(c, result)
}
