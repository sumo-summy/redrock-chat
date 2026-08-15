package handler

import (
	"strconv"

	"github.com/gin-gonic/gin"

	"redrock-chat-server/internal/dto"
	"redrock-chat-server/internal/service"
	"redrock-chat-server/pkg/response"
)

// ContactHandler 通讯录相关 handler
type ContactHandler struct {
	contactSvc *service.ContactService
}

func NewContactHandler(contactSvc *service.ContactService) *ContactHandler {
	return &ContactHandler{contactSvc: contactSvc}
}

// ListMembers GET /api/v1/members —— 成员列表（鉴权）
func (h *ContactHandler) ListMembers(c *gin.Context) {
	var query dto.MemberListQuery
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

	result, err := h.contactSvc.ListMembers(query)
	if err != nil {
		response.InternalError(c, "查询失败: "+err.Error())
		return
	}
	response.Success(c, result)
}

// GetMember GET /api/v1/members/:id —— 成员详情（鉴权）
func (h *ContactHandler) GetMember(c *gin.Context) {
	id, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil {
		response.Fail(c, response.CodeBadRequest, "无效的成员 ID")
		return
	}

	member, err := h.contactSvc.GetMember(id)
	if err != nil {
		response.NotFound(c, "成员不存在")
		return
	}
	response.Success(c, member)
}
