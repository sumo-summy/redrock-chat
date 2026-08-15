package router

import (
	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"redrock-chat-server/internal/config"
	"redrock-chat-server/internal/handler"
	"redrock-chat-server/internal/middleware"
	"redrock-chat-server/internal/service"
)

// Setup 初始化路由
func Setup(db *gorm.DB, cfg *config.Config) *gin.Engine {
	if cfg.Server.Mode == "release" {
		gin.SetMode(gin.ReleaseMode)
	}

	r := gin.Default()

	// 生产环境跨域
	r.Use(middleware.CORS())

	// 初始化 service 层
	authSvc := service.NewAuthService(db, cfg)
	contactSvc := service.NewContactService(db)
	sessionSvc := service.NewSessionService(db)
	msgSvc := service.NewMessageService(db)
	docSvc := service.NewDocService(db)

	// 初始化 handler 层
	authH := handler.NewAuthHandler(authSvc)
	contactH := handler.NewContactHandler(contactSvc)
	sessionH := handler.NewSessionHandler(sessionSvc)
	msgH := handler.NewMessageHandler(msgSvc)
	docH := handler.NewDocHandler(docSvc)

	// 路由注册
	api := r.Group("/api/v1")

	// 公开路由 —— 不需要鉴权
	public := api.Group("")
	{
		public.POST("/auth/login", authH.Login)
	}

	// 私有路由 —— 需要 JWT 鉴权
	private := api.Group("")
	private.Use(middleware.Auth(cfg.JWT.Secret))
	{
		// 认证
		private.POST("/auth/logout", authH.Logout)
		private.GET("/me", authH.GetMe)

		// 通讯录
		private.GET("/members", contactH.ListMembers)
		private.GET("/members/:id", contactH.GetMember)

		// 会话
		private.GET("/sessions", sessionH.ListSessions)
		private.POST("/sessions", sessionH.CreateSession)

		// 消息
		private.GET("/sessions/:id/messages", msgH.ListMessages)
		private.POST("/sessions/:id/messages", msgH.SendMessage)

		// 文档
		private.GET("/documents", docH.ListDocuments)
		private.GET("/documents/:id", docH.GetDocument)
	}

	return r
}
