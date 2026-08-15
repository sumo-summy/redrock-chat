package config

import (
	"strings"

	"github.com/spf13/viper"
)

// Config 全局配置
type Config struct {
	Server   ServerConfig   `mapstructure:"server"`
	Database DatabaseConfig `mapstructure:"database"`
	JWT      JWTConfig      `mapstructure:"jwt"`
	SSO      SSOConfig      `mapstructure:"sso"`
	OpenIM   OpenIMConfig   `mapstructure:"openim"`
}

type ServerConfig struct {
	Host string `mapstructure:"host"`
	Port int    `mapstructure:"port"`
	Mode string `mapstructure:"mode"` // debug / release
}

type DatabaseConfig struct {
	Host    string `mapstructure:"host"`
	Port    int    `mapstructure:"port"`
	User    string `mapstructure:"user"`
	Pass    string `mapstructure:"password"`
	DBName  string `mapstructure:"dbname"`
	Charset string `mapstructure:"charset"`
}

type JWTConfig struct {
	Secret      string `mapstructure:"secret"`
	ExpireHours int    `mapstructure:"expire_hours"`
}

// SSOConfig 文档系统 OAuth2 配置
type SSOConfig struct {
	Enabled     bool   `mapstructure:"enabled"`      // false 时走 mock 模式，开发用
	ClientID    string `mapstructure:"client_id"`
	ClientSecret string `mapstructure:"client_secret"`
	TokenURL    string `mapstructure:"token_url"`    // 用 code 换 access_token
	UserInfoURL string `mapstructure:"userinfo_url"` // 用 access_token 取用户信息
	RedirectURI string `mapstructure:"redirect_uri"`
}

// OpenIMConfig OpenIM Server 管理 API 配置
type OpenIMConfig struct {
	Enabled     bool   `mapstructure:"enabled"`      // false 时 login 响应不带 openim 字段
	APIAddr     string `mapstructure:"api_addr"`     // OpenIM API 地址
	WSAddr      string `mapstructure:"ws_addr"`      // OpenIM WebSocket 地址
	AdminUser   string `mapstructure:"admin_user"`   // OpenIM 管理员账号
	AdminSecret string `mapstructure:"admin_secret"` // OpenIM 管理员密钥
}

func Load() *Config {
	v := viper.New()
	v.SetConfigName("config")
	v.SetConfigType("yaml")
	v.AddConfigPath("../configs")
	v.AddConfigPath("./configs")
	v.AddConfigPath("./")

	// 默认值
	v.SetDefault("server.host", "0.0.0.0")
	v.SetDefault("server.port", 8080)
	v.SetDefault("server.mode", "debug")
	v.SetDefault("database.charset", "utf8mb4")
	v.SetDefault("jwt.expire_hours", 2)
	v.SetDefault("sso.enabled", false)
	v.SetDefault("openim.enabled", false)

	if err := v.ReadInConfig(); err != nil {
		panic("读取配置文件失败: " + err.Error())
	}

	var cfg Config
	if err := v.Unmarshal(&cfg); err != nil {
		panic("解析配置文件失败: " + err.Error())
	}

	// 环境变量覆盖（生产环境用）
	if v.IsSet("DATABASE_HOST") {
		cfg.Database.Host = v.GetString("DATABASE_HOST")
	}
	if v.IsSet("DATABASE_PASSWORD") {
		cfg.Database.Pass = v.GetString("DATABASE_PASSWORD")
	}
	if v.IsSet("JWT_SECRET") {
		cfg.JWT.Secret = v.GetString("JWT_SECRET")
	}

	// 配置校验
	if cfg.JWT.Secret == "" {
		cfg.JWT.Secret = "dev-secret-change-me"
	}
	if cfg.Database.Pass == "" && strings.Contains(cfg.Database.Host, "localhost") {
		cfg.Database.Pass = ""
	}

	return &cfg
}
