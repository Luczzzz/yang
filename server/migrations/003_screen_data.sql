-- Fixed manually maintained dashboard values and shared import history.
CREATE TABLE IF NOT EXISTS screen_data_state (
  id TINYINT NOT NULL,
  doc LONGTEXT NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
