package service

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"redrock-chat-server/internal/config"
	"redrock-chat-server/internal/dto"
)

// OpenIMService 对接 OpenIM Server 管理 API
type OpenIMService struct {
	cfg *config.OpenIMConfig
}

func NewOpenIMService(cfg *config.OpenIMConfig) *OpenIMService {
	return &OpenIMService{cfg: cfg}
}

// GetUserToken 为用户签发 OpenIM token
// 调用 OpenIM 管理 API: POST /auth/user_token
func (s *OpenIMService) GetUserToken(userID string) (*dto.OpenIM, error) {
	if !s.cfg.Enabled {
		return nil, nil // 未启用 OpenIM，返回 nil，login 响应不带 openim 字段
	}

	// 步骤 1：管理员登录获取 admin token
	adminToken, err := s.adminLogin()
	if err != nil {
		return nil, fmt.Errorf("OpenIM 管理员登录失败: %w", err)
	}

	// 步骤 2：用 admin token 为用户签发 user token
	userToken, err := s.requestUserToken(adminToken, userID)
	if err != nil {
		return nil, fmt.Errorf("OpenIM 用户 token 签发失败: %w", err)
	}

	return &dto.OpenIM{
		UserID:  userID,
		Token:   userToken,
		APIAddr: s.cfg.APIAddr,
		WSAddr:  s.cfg.WSAddr,
	}, nil
}

// adminLogin OpenIM 管理员登录
func (s *OpenIMService) adminLogin() (string, error) {
	body := map[string]interface{}{
		"secret":     s.cfg.AdminSecret,
		"platformID": 1, // Admin 平台
		"userID":     s.cfg.AdminUser,
	}
	result, err := s.postJSON(s.cfg.APIAddr+"/auth/user_token", body, "")
	if err != nil {
		return "", err
	}
	token, ok := result["token"].(string)
	if !ok {
		return "", fmt.Errorf("admin token 解析失败: %v", result)
	}
	return token, nil
}

// requestUserToken 为用户签发 token
func (s *OpenIMService) requestUserToken(adminToken, userID string) (string, error) {
	body := map[string]interface{}{
		"userID":     userID,
		"platformID": 2, // Web 平台
		"secret":     s.cfg.AdminSecret,
	}
	result, err := s.postJSON(s.cfg.APIAddr+"/auth/user_token", body, adminToken)
	if err != nil {
		return "", err
	}
	token, ok := result["token"].(string)
	if !ok {
		return "", fmt.Errorf("user token 解析失败: %v", result)
	}
	return token, nil
}

// postJSON 发送 POST JSON 请求
func (s *OpenIMService) postJSON(urlStr string, body map[string]interface{}, token string) (map[string]interface{}, error) {
	jsonBody, _ := json.Marshal(body)
	req, err := http.NewRequest("POST", urlStr, strings.NewReader(string(jsonBody)))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}

	client := &http.Client{Timeout: 10 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	respBody, _ := io.ReadAll(resp.Body)
	var result struct {
		ErrCode int                    `json:"errCode"`
		ErrMsg  string                 `json:"errMsg"`
		Data    map[string]interface{} `json:"data"`
	}
	if err := json.Unmarshal(respBody, &result); err != nil {
		return nil, fmt.Errorf("响应解析失败: %w, body: %s", err, string(respBody))
	}
	if result.ErrCode != 0 {
		return nil, fmt.Errorf("OpenIM API 错误: %s", result.ErrMsg)
	}
	if result.Data == nil {
		return map[string]interface{}{}, nil
	}
	return result.Data, nil
}

// GenerateUserID 根据 SSO uid 生成 OpenIM userID
func GenerateUserID(ssoUID string) string {
	return "rc-" + ssoUID
}
