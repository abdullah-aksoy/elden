CREATE TABLE IF NOT EXISTS users (
  id CHAR(24) PRIMARY KEY,
  email VARCHAR(254) NOT NULL,
  password VARCHAR(255) NOT NULL,
  name VARCHAR(80) NOT NULL,
  phone VARCHAR(30) NULL,
  avatar VARCHAR(2048) NULL,
  location JSON NULL,
  rating_average DOUBLE NOT NULL DEFAULT 0,
  rating_count INT NOT NULL DEFAULT 0,
  token_version INT NOT NULL DEFAULT 0,
  is_demo TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS listings (
  id CHAR(24) PRIMARY KEY,
  seller_id CHAR(24) NOT NULL,
  title VARCHAR(120) NOT NULL,
  description TEXT NOT NULL,
  price DOUBLE NOT NULL,
  category VARCHAR(60) NOT NULL,
  item_condition VARCHAR(60) NOT NULL,
  images MEDIUMTEXT NOT NULL,
  location JSON NULL,
  city VARCHAR(120) NULL,
  district VARCHAR(120) NULL,
  lat DOUBLE NULL,
  lng DOUBLE NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'aktif',
  views INT NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_listings_status_created (status, created_at),
  KEY ix_listings_seller_created (seller_id, created_at),
  KEY ix_listings_category (category, status, created_at),
  KEY ix_listings_city (city, district),
  KEY ix_listings_geo (status, lat, lng),
  CONSTRAINT fk_listings_seller FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS favorites (
  listing_id CHAR(24) NOT NULL,
  user_id CHAR(24) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (listing_id, user_id),
  KEY ix_favorites_user (user_id),
  CONSTRAINT fk_favorites_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  CONSTRAINT fk_favorites_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS messages (
  id CHAR(24) PRIMARY KEY,
  seq BIGINT NOT NULL AUTO_INCREMENT,
  listing_id CHAR(24) NOT NULL,
  sender_id CHAR(24) NOT NULL,
  receiver_id CHAR(24) NOT NULL,
  text VARCHAR(500) NOT NULL DEFAULT '',
  image VARCHAR(2048) NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_messages_seq (seq),
  KEY ix_messages_listing (listing_id, seq),
  KEY ix_messages_sender (sender_id, seq),
  KEY ix_messages_receiver (receiver_id, seq),
  KEY ix_messages_unread (receiver_id, is_read),
  CONSTRAINT fk_messages_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_messages_receiver FOREIGN KEY (receiver_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS purchase_requests (
  id CHAR(24) PRIMARY KEY,
  listing_id CHAR(24) NOT NULL,
  buyer_id CHAR(24) NOT NULL,
  seller_id CHAR(24) NOT NULL,
  status VARCHAR(40) NOT NULL,
  initiated_by VARCHAR(10) NOT NULL,
  rating_submitted TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_purchases_listing (listing_id, status),
  KEY ix_purchases_seller (seller_id, status, created_at),
  KEY ix_purchases_buyer (buyer_id, status, created_at),
  CONSTRAINT fk_purchases_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  CONSTRAINT fk_purchases_buyer FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_purchases_seller FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS password_resets (
  id CHAR(24) PRIMARY KEY,
  user_id CHAR(24) NOT NULL,
  token_hash CHAR(64) NOT NULL,
  expires_at DATETIME(3) NOT NULL,
  used_at DATETIME(3) NULL,
  UNIQUE KEY uq_password_resets_token (token_hash),
  CONSTRAINT fk_password_resets_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS push_tokens (
  expo_push_token VARCHAR(255) PRIMARY KEY,
  user_id CHAR(24) NOT NULL,
  platform VARCHAR(30) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_push_tokens_user (user_id, updated_at),
  CONSTRAINT fk_push_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS promotions (
  id CHAR(24) PRIMARY KEY,
  listing_id CHAR(24) NOT NULL,
  seller_id CHAR(24) NOT NULL,
  package_id VARCHAR(40) NOT NULL,
  scope VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL,
  merchant_oid VARCHAR(64) NOT NULL,
  payment_status VARCHAR(1000) NULL,
  amount_kurus INT NOT NULL,
  starts_at DATETIME(3) NULL,
  ends_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_promotions_oid (merchant_oid),
  KEY ix_promotions_listing (listing_id, status, ends_at),
  CONSTRAINT fk_promotions_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  CONSTRAINT fk_promotions_seller FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS stories (
  id CHAR(24) PRIMARY KEY,
  listing_id CHAR(24) NOT NULL,
  seller_id CHAR(24) NOT NULL,
  video_url VARCHAR(2048) NOT NULL,
  thumb_url VARCHAR(2048) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  expires_at DATETIME(3) NOT NULL,
  KEY ix_stories_expires (expires_at),
  CONSTRAINT fk_stories_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  CONSTRAINT fk_stories_seller FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS questions (
  id CHAR(24) PRIMARY KEY,
  listing_id CHAR(24) NOT NULL,
  asker_id CHAR(24) NOT NULL,
  seller_id CHAR(24) NOT NULL,
  text VARCHAR(400) NOT NULL,
  answer_text VARCHAR(800) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  answered_at DATETIME(3) NULL,
  KEY ix_questions_listing (listing_id, created_at),
  CONSTRAINT fk_questions_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  CONSTRAINT fk_questions_asker FOREIGN KEY (asker_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_questions_seller FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS ratings (
  id CHAR(24) PRIMARY KEY,
  user_id CHAR(24) NOT NULL,
  reviewer_id CHAR(24) NOT NULL,
  listing_id CHAR(24) NULL,
  rating TINYINT NOT NULL,
  comment VARCHAR(2000) NULL,
  reply_text VARCHAR(2000) NULL,
  reply_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_ratings_once (user_id, reviewer_id, listing_id),
  CONSTRAINT fk_ratings_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ratings_reviewer FOREIGN KEY (reviewer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_ratings_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS reports (
  id CHAR(24) PRIMARY KEY,
  listing_id CHAR(24) NOT NULL,
  reporter_id CHAR(24) NOT NULL,
  reason VARCHAR(200) NOT NULL,
  description VARCHAR(2000) NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'beklemede',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT fk_reports_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  CONSTRAINT fk_reports_reporter FOREIGN KEY (reporter_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS blocks (
  blocker_id CHAR(24) NOT NULL,
  blocked_id CHAR(24) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (blocker_id, blocked_id),
  KEY ix_blocks_blocked (blocked_id),
  CONSTRAINT fk_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS offers (
  id CHAR(24) PRIMARY KEY,
  seq BIGINT NOT NULL AUTO_INCREMENT,
  listing_id CHAR(24) NOT NULL,
  buyer_id CHAR(24) NOT NULL,
  seller_id CHAR(24) NOT NULL,
  price DOUBLE NOT NULL,
  offered_by VARCHAR(10) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_offers_seq (seq),
  KEY ix_offers_pair (listing_id, buyer_id, seq),
  CONSTRAINT fk_offers_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE,
  CONSTRAINT fk_offers_buyer FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_offers_seller FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS saved_searches (
  id CHAR(24) PRIMARY KEY,
  user_id CHAR(24) NOT NULL,
  search VARCHAR(200) NULL,
  category VARCHAR(120) NULL,
  item_condition VARCHAR(120) NULL,
  city VARCHAR(120) NULL,
  district VARCHAR(120) NULL,
  min_price DOUBLE NULL,
  max_price DOUBLE NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY ix_saved_searches_user (user_id, created_at),
  KEY ix_saved_searches_category (category),
  CONSTRAINT fk_saved_searches_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS notifications (
  id CHAR(24) PRIMARY KEY,
  user_id CHAR(24) NOT NULL,
  listing_id CHAR(24) NOT NULL,
  type VARCHAR(20) NOT NULL,
  title VARCHAR(120) NOT NULL,
  body VARCHAR(400) NOT NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY uq_notifications_once (user_id, listing_id, type),
  KEY ix_notifications_user (user_id, created_at),
  CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_notifications_listing FOREIGN KEY (listing_id) REFERENCES listings(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS app_flags (
  name VARCHAR(60) PRIMARY KEY,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
