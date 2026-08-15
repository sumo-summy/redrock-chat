package handler

import (
	"github.com/gin-gonic/gin"

	"redrock-chat-server/internal/dto"
	"redrock-chat-server/internal/service"
	"redrock-chat-server/pkg/response"
)

// DocHandler 文档相关 handler
type DocHandler struct {
	docSvc *service.DocService
}

func NewDocHandler(docSvc *service.DocService) *DocHandler {
	return &DocHandler{docSvc: docSvc}
}

// ListDocuments GET /api/v1/documents —— 文档列表（鉴权）
func (h *DocHandler) ListDocuments(c *gin.Context) {
	var query dto.DocumentListQuery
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

	result, err := h.docSvc.ListDocuments(query)
	if err != nil {
		response.InternalError(c, "查询失败: "+err.Error())
		return
	}
	response.Success(c, result)
}

// GetDocument GET /api/v1/documents/:id —— 文档详情（鉴权）
func (h *DocHandler) GetDocument(c *gin.Context) {
	id := c.Param("id")
	if id == "" {
		response.Fail(c, response.CodeBadRequest, "文档 ID 不能为空")
		return
	}

	doc, err := h.docSvc.GetDocument(id)
	if err != nil {
		response.NotFound(c, "文档不存在")
		return
	}
	response.Success(c, doc)
}
