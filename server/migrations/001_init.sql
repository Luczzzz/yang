-- 阳光沐苗共享演示环境：初始 schema
-- 所有时间戳列由应用以 UTC 写入；业务领域中的时间字符串保持与既有后台一致的本地时间格式。

CREATE TABLE IF NOT EXISTS accounts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  display_name VARCHAR(128) NOT NULL,
  role VARCHAR(32) NOT NULL,
  unit VARCHAR(128) NULL,
  staff_id VARCHAR(64) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME(3) NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  last_login_at DATETIME(3) NULL,
  password_changed_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_accounts_username (username),
  UNIQUE KEY uq_accounts_staff_id (staff_id),
  KEY idx_accounts_active (active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) NOT NULL,
  account_id BIGINT UNSIGNED NOT NULL,
  csrf_hash CHAR(64) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  last_seen_at DATETIME(3) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  revoked_at DATETIME(3) NULL,
  ip VARCHAR(64) NULL,
  user_agent VARCHAR(255) NULL,
  PRIMARY KEY (token_hash),
  KEY idx_sessions_account (account_id),
  KEY idx_sessions_expires (expires_at),
  CONSTRAINT fk_sessions_account FOREIGN KEY (account_id) REFERENCES accounts (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  username VARCHAR(64) NOT NULL,
  ip VARCHAR(64) NOT NULL,
  success TINYINT(1) NOT NULL DEFAULT 0,
  attempted_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_login_attempts_user (username, attempted_at),
  KEY idx_login_attempts_ip (ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS business_meta (
  id TINYINT NOT NULL,
  revision BIGINT UNSIGNED NOT NULL DEFAULT 0,
  next_seq BIGINT UNSIGNED NOT NULL DEFAULT 1,
  initialized TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO business_meta (id, revision, next_seq, initialized, updated_at)
VALUES (1, 0, 1, 0, CURRENT_TIMESTAMP(3));

CREATE TABLE IF NOT EXISTS persons (
  id VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  sex VARCHAR(8) NOT NULL,
  age INT NOT NULL,
  place VARCHAR(255) NOT NULL,
  photo LONGTEXT NULL,
  national_id VARCHAR(32) NULL,
  current_address VARCHAR(255) NULL,
  school VARCHAR(255) NULL,
  school_class VARCHAR(128) NULL,
  teacher_phone VARCHAR(64) NULL,
  guardian_phone VARCHAR(64) NULL,
  unit VARCHAR(128) NOT NULL,
  care VARCHAR(32) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  tags LONGTEXT NOT NULL,
  updated_at VARCHAR(32) NOT NULL,
  ordinal INT NOT NULL,
  PRIMARY KEY (id),
  KEY idx_persons_ordinal (ordinal),
  KEY idx_persons_active (active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS activities (
  id VARCHAR(64) NOT NULL,
  category VARCHAR(32) NOT NULL,
  name VARCHAR(255) NOT NULL,
  date VARCHAR(32) NOT NULL,
  place VARCHAR(255) NOT NULL,
  count INT NOT NULL,
  unit VARCHAR(128) NOT NULL,
  updated_at VARCHAR(32) NOT NULL,
  ordinal INT NOT NULL,
  PRIMARY KEY (id),
  KEY idx_activities_ordinal (ordinal)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS visits (
  id VARCHAR(64) NOT NULL,
  category VARCHAR(32) NOT NULL,
  person_id VARCHAR(64) NOT NULL,
  date VARCHAR(32) NOT NULL,
  visitor VARCHAR(128) NOT NULL,
  method VARCHAR(32) NOT NULL,
  outcome VARCHAR(32) NOT NULL,
  note LONGTEXT NOT NULL,
  updated_at VARCHAR(32) NOT NULL,
  ordinal INT NOT NULL,
  PRIMARY KEY (id),
  KEY idx_visits_ordinal (ordinal),
  KEY idx_visits_person (person_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workflow_alerts (
  id VARCHAR(64) NOT NULL,
  source_department VARCHAR(128) NOT NULL,
  source_record_id VARCHAR(128) NOT NULL,
  category VARCHAR(32) NOT NULL,
  level VARCHAR(32) NOT NULL,
  time VARCHAR(32) NOT NULL,
  place VARCHAR(255) NOT NULL,
  person_id VARCHAR(64) NULL,
  identity_status VARCHAR(32) NOT NULL,
  created_at VARCHAR(32) NOT NULL,
  updated_at VARCHAR(32) NOT NULL,
  doc LONGTEXT NOT NULL,
  ordinal INT NOT NULL,
  PRIMARY KEY (id),
  KEY idx_alerts_ordinal (ordinal),
  KEY idx_alerts_category (category),
  KEY idx_alerts_level (level),
  KEY idx_alerts_person (person_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workflow_tasks (
  id VARCHAR(64) NOT NULL,
  alert_id VARCHAR(64) NOT NULL,
  state VARCHAR(32) NOT NULL,
  unit VARCHAR(128) NOT NULL,
  assignee_id VARCHAR(64) NULL,
  due_date VARCHAR(32) NOT NULL,
  doc LONGTEXT NOT NULL,
  ordinal INT NOT NULL,
  PRIMARY KEY (id),
  KEY idx_tasks_ordinal (ordinal),
  KEY idx_tasks_alert (alert_id),
  KEY idx_tasks_unit (unit),
  KEY idx_tasks_assignee (assignee_id),
  KEY idx_tasks_state (state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workflow_notifications (
  id VARCHAR(64) NOT NULL,
  doc LONGTEXT NOT NULL,
  ordinal INT NOT NULL,
  PRIMARY KEY (id),
  KEY idx_notifications_ordinal (ordinal)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS workflow_staff (
  id VARCHAR(64) NOT NULL,
  name VARCHAR(128) NOT NULL,
  role VARCHAR(32) NOT NULL,
  unit VARCHAR(128) NULL,
  ordinal INT NOT NULL,
  PRIMARY KEY (id),
  KEY idx_staff_ordinal (ordinal)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
