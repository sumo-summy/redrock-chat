package handler

import (
	"github.com/gin-gonic/gin"

	"redrock-chat-server/internal/dto"
	"redrock-chat-server/internal/service"
	"redrock-chat-server/pkg/response"
)

// AuthHandler 认证相关 handler
type AuthHandler struct {
	authSvc *service.AuthService
}

func NewAuthHandler(authSvc *service.AuthService) *AuthHandler {
	return &AuthHandler{authSvc: authSvc}
}

// Login POST /api/v1/auth/login —— SSO 授权码登录（不鉴权）
func (h *AuthHandler) Login(c *gin.Context) {
	var req dto.LoginRequest
	if err := c.ShouldBindJSON(&req); err != nil {
		response.Fail(c, response.CodeBadRequest, "参数错误: "+err.Error())
		return
	}
	if req.Code == "" {
		response.Fail(c, response.CodeBadRequest, "code 不能为空")
		return
	}

	result, err := h.authSvc.Login(req.Code, req.RedirectURI)
	if err != nil {
		response.InternalError(c, "登录失败: "+err.Error())
		return
	}
	response.Success(c, result)
}

// Logout POST /api/v1/auth/logout —— 退出登录（鉴权）
func (h *AuthHandler) Logout(c *gin.Context) {
	userID := c.GetInt64("user_id")
	_ = h.authSvc.Logout(userID)
	response.SuccessNil(c)
}

// GetMe GET /api/v1/me —— 当前用户信息（鉴权）
func (h *AuthHandler) GetMe(c *gin.Context) {
	userID := c.GetInt64("user_id")
	user, err := h.authSvc.GetMe(userID)
	if err != nil {
		response.NotFound(c, "用户不存在")
		return
	}
	response.Success(c, user)
}
