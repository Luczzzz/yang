-- 问卷版本、轮次、作答记录与导入批次作为同一业务快照持久化
CREATE TABLE IF NOT EXISTS questionnaire_state (
  id TINYINT NOT NULL,
  doc LONGTEXT NOT NULL,
  updated_at DATETIME(3) NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 兼容此前选填身份证号的演示数据：缺失或重复时补为唯一合成值（共享演示环境仅存放虚拟数据）
UPDATE persons
SET national_id = CONCAT('0000000000', LPAD(ordinal, 8, '0'))
WHERE national_id IS NULL OR TRIM(national_id) = '';

UPDATE persons p
JOIN (
  SELECT national_id, MIN(ordinal) AS keep_ordinal
  FROM persons
  WHERE national_id IS NOT NULL
  GROUP BY national_id
  HAVING COUNT(*) > 1
) keep
  ON p.national_id = keep.national_id
 AND p.ordinal > keep.keep_ordinal
SET p.national_id = CONCAT('0000000000', LPAD(p.ordinal, 8, '0'));
