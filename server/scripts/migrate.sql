-- redrock_chat 数据库初始化脚本
-- 手动执行: mysql -u root -p < scripts/migrate.sql

SET NAMES utf8mb4;
CREATE DATABASE IF NOT EXISTS redrock_chat DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE redrock_chat;

-- 用户表
CREATE TABLE IF NOT EXISTS users (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    sso_uid     VARCHAR(128) NOT NULL DEFAULT '',
    name        VARCHAR(64)  NOT NULL DEFAULT '',
    avatar      VARCHAR(512) NOT NULL DEFAULT '',
    department  VARCHAR(128) NOT NULL DEFAULT '',
    position    VARCHAR(64)  NOT NULL DEFAULT '',
    email       VARCHAR(128) NOT NULL DEFAULT '',
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_sso_uid (sso_uid)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 会话表
CREATE TABLE IF NOT EXISTS sessions (
    id          BIGINT AUTO_INCREMENT PRIMARY KEY,
    type        TINYINT NOT NULL DEFAULT 1 COMMENT '1=私聊 2=群聊',
    name        VARCHAR(128) NOT NULL DEFAULT '',
    avatar      VARCHAR(512) NOT NULL DEFAULT '',
    subtitle    VARCHAR(256) NOT NULL DEFAULT '',
    creator_id  BIGINT NOT NULL DEFAULT 0,
    last_msg    TEXT,
    last_time   BIGINT NOT NULL DEFAULT 0 COMMENT '毫秒时间戳',
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_last_time (last_time)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 会话成员关联表
CREATE TABLE IF NOT EXISTS session_members (
    session_id  BIGINT NOT NULL,
    user_id     BIGINT NOT NULL,
    role         TINYINT NOT NULL DEFAULT 0 COMMENT '0=普通 1=群主',
    joined_at    BIGINT NOT NULL DEFAULT 0,
    PRIMARY KEY (session_id, user_id),
    INDEX idx_user_id (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 消息表
CREATE TABLE IF NOT EXISTS messages (
    id           BIGINT AUTO_INCREMENT PRIMARY KEY,
    session_id   BIGINT NOT NULL,
    sender_id    BIGINT NOT NULL,
    sender_name  VARCHAR(64) NOT NULL DEFAULT '',
    type         TINYINT NOT NULL DEFAULT 1 COMMENT '1=text',
    content      TEXT,
    created_at   BIGINT NOT NULL DEFAULT 0 COMMENT '毫秒时间戳',
    INDEX idx_session_created (session_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 文档表
CREATE TABLE IF NOT EXISTS documents (
    id          VARCHAR(64) PRIMARY KEY,
    title       VARCHAR(256) NOT NULL DEFAULT '',
    creator     VARCHAR(64)  NOT NULL DEFAULT '',
    content     LONGTEXT,
    updated_at  BIGINT NOT NULL DEFAULT 0 COMMENT '毫秒时间戳',
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ========== 测试数据（可选）==========

-- 插入测试用户
INSERT INTO users (sso_uid, name, avatar, department, position, email) VALUES
('mock-001', '林墨', '', '产品研发部', '部员', 'linmo@redrock.team'),
('mock-002', '周洋', '', '产品研发部', '部长', 'zhouyang@redrock.team'),
('mock-003', '陈昕', '', '视觉设计部', '部员', 'chenxin@redrock.team'),
('mock-004', '罗琪', '', '站务部', '站长', 'luoqi@redrock.team'),
('mock-005', '张然', '', '产品研发部', '部员', 'zhangran@redrock.team'),
('mock-006', '何雨', '', '运营部', '部长', 'heyu@redrock.team')
ON DUPLICATE KEY UPDATE name=VALUES(name);

-- 插入测试文档
INSERT INTO documents (id, title, creator, content, updated_at) VALUES
('doc-1', 'Redrock Chat Web 端技术方案', '林墨', '# 项目目标\n构建一个清晰、可靠、可持续迭代的站内即时通讯 Web 应用。', 1723600000000),
('doc-2', '2026 秋季招新工作安排', '何雨', '# 工作安排\n本学期招新分为线上宣传、线下宣讲、面试与结果公示四个阶段。', 1723400000000),
('doc-3', '前端代码规范 v2.3', '张然', '# 基本原则\n保持组件职责单一，命名表达业务含义。', 1723200000000),
('doc-4', '品牌视觉使用指南', '陈昕', '# 品牌气质\n真诚、年轻、有行动力。', 1723000000000)
ON DUPLICATE KEY UPDATE title=VALUES(title);
