package service

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"

	"redrock-chat-server/internal/config"
)

// SSOUserInfo 文档系统 SSO 返回的用户信息
type SSOUserInfo struct {
	UID    string `json:"uid"`     // 用户唯一标识
	Name   string `json:"name"`    // 昵称
	Avatar string `json:"avatar"`  // 头像 URL
	Email  string `json:"email"`   // 邮箱
}

// SSOService 对接文档系统 OAuth2
type SSOService struct {
	cfg *config.SSOConfig
}

func NewSSOService(cfg *config.SSOConfig) *SSOService {
	return &SSOService{cfg: cfg}
}

// ExchangeCode 用授权码换 access_token
func (s *SSOService) ExchangeCode(code, redirectURI string) (string, error) {
	if !s.cfg.Enabled {
		// Mock 模式：直接用 code 作为 uid
		return code, nil
	}

	data := url.Values{
		"grant_type":    {"authorization_code"},
		"code":          {code},
		"client_id":     {s.cfg.ClientID},
		"client_secret": {s.cfg.ClientSecret},
		"redirect_uri":  {redirectURI},
	}

	resp, err := http.PostForm(s.cfg.TokenURL, data)
	if err != nil {
		return "", fmt.Errorf("SSO token 接口请求失败: %w", err)
	}
	defer resp.Body.Close()

	var result struct {
		AccessToken string `json:"access_token"`
		Error       string `json:"error"`
		ErrorDesc   string `json:"error_description"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return "", fmt.Errorf("SSO token 响应解析失败: %w", err)
	}
	if result.Error != "" {
		return "", fmt.Errorf("SSO 授权失败: %s - %s", result.Error, result.ErrorDesc)
	}
	return result.AccessToken, nil
}

// GetUserInfo 用 access_token 获取用户信息
func (s *SSOService) GetUserInfo(accessToken string) (*SSOUserInfo, error) {
	if !s.cfg.Enabled {
		// Mock 模式：返回测试用户
		return &SSOUserInfo{
			UID:   accessToken,
			Name:  "测试用户",
			Email: "test@redrock.team",
		}, nil
	}

	req, err := http.NewRequest("GET", s.cfg.UserInfoURL, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+accessToken)

	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		return nil, fmt.Errorf("SSO userinfo 接口请求失败: %w", err)
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)
	var info SSOUserInfo
	if err := json.Unmarshal(body, &info); err != nil {
		return nil, fmt.Errorf("SSO userinfo 响应解析失败: %w", err)
	}

	// uid 为空时用 accessToken 前缀作为兜底
	if info.UID == "" {
		info.UID = "sso-" + accessToken[:min(len(accessToken), 16)]
	}
	return &info, nil
}

// GetAuthorizeURL 生成 SSO 授权页跳转 URL（后端用，前端也可以自己拼）
func (s *SSOService) GetAuthorizeURL(state string) string {
	params := url.Values{
		"response_type": {"code"},
		"client_id":     {s.cfg.ClientID},
		"redirect_uri":  {s.cfg.RedirectURI},
		"state":         {state},
	}
	return s.cfg.TokenURL[:strings.LastIndex(s.cfg.TokenURL, "/")] + "/authorize?" + params.Encode()
}

func min(a, b int) int {
	if a < b {
		return a
	}
	return b
}
