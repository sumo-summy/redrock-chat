package response

import "github.com/gin-gonic/gin"

// Success 成功响应 —— {code:0, msg:"ok", data:...}
func Success(c *gin.Context, data interface{}) {
	c.JSON(200, gin.H{
		"code": 0,
		"msg":  "ok",
		"data": data,
	})
}

// SuccessNil 成功但无数据 —— {code:0, msg:"ok", data:null}
func SuccessNil(c *gin.Context) {
	c.JSON(200, gin.H{
		"code": 0,
		"msg":  "ok",
		"data": nil,
	})
}

// Fail 业务失败 —— {code:非0, msg:错误信息, data:null}
func Fail(c *gin.Context, code int, msg string) {
	c.JSON(200, gin.H{
		"code": code,
		"msg":  msg,
		"data": nil,
	})
}

// FailWithMsg 常用错误码
const (
	CodeUnauthorized  = 1 // token 失效
	CodeForbidden     = 2 // 无权限
	CodeNotFound      = 3 // 不存在
	CodeBadRequest    = 4 // 参数错误
	CodeInternalError = 5 // 服务器内部错误
)

// Unauthorized 401 鉴权失败
func Unauthorized(c *gin.Context, msg string) {
	c.JSON(401, gin.H{
		"code": CodeUnauthorized,
		"msg":  msg,
		"data": nil,
	})
}

// NotFound 404
func NotFound(c *gin.Context, msg string) {
	c.JSON(200, gin.H{
		"code": CodeNotFound,
		"msg":  msg,
		"data": nil,
	})
}

// InternalError 服务器内部错误
func InternalError(c *gin.Context, msg string) {
	c.JSON(500, gin.H{
		"code": CodeInternalError,
		"msg":  msg,
		"data": nil,
	})
}
