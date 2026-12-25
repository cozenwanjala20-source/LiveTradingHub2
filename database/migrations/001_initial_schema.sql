
-- LiveMarketHub Production PostgreSQL / Supabase Migration Schema
-- Use integer minor units for fiat (cents) and high-precision integer/BIGINT scaled units for crypto.
-- Never use FLOAT/DOUBLE for financial accounting.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(200) UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  account_status VARCHAR(24) NOT NULL DEFAULT 'active' CHECK (account_status IN ('active','suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name VARCHAR(120) NOT NULL,
  phone VARCHAR(24),
  country_code VARCHAR(8) DEFAULT 'KE',
  kyc_status VARCHAR(24) NOT NULL DEFAULT 'unverified' CHECK (kyc_status IN ('unverified','pending','verified','rejected')),
  two_factor_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  totp_secret_encrypted TEXT,
  live_mode_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT UNIQUE NOT NULL,
  ip_address INET,
  user_agent TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_user_sessions_user ON user_sessions(user_id);

CREATE TABLE accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  account_type VARCHAR(16) NOT NULL CHECK (account_type IN ('demo','live')),
  broker VARCHAR(32) NOT NULL DEFAULT 'internal',
  external_account_ref VARCHAR(120),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, is_demo)
);

CREATE TABLE wallet_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  currency VARCHAR(8) NOT NULL CHECK (currency IN ('KES','USD','USDT','BTC','ETH')),
  available_minor BIGINT NOT NULL DEFAULT 0 CHECK (available_minor >= 0),
  pending_deposit_minor BIGINT NOT NULL DEFAULT 0 CHECK (pending_deposit_minor >= 0),
  pending_withdrawal_minor BIGINT NOT NULL DEFAULT 0 CHECK (pending_withdrawal_minor >= 0),
  allocated_minor BIGINT NOT NULL DEFAULT 0 CHECK (allocated_minor >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(wallet_id, currency)
);

CREATE TABLE ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reference VARCHAR(64) UNIQUE NOT NULL,
  debit_account VARCHAR(80) NOT NULL,
  credit_account VARCHAR(80) NOT NULL,
  currency VARCHAR(8) NOT NULL CHECK (currency IN ('KES','USD','USDT','BTC','ETH')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  entry_type VARCHAR(24) NOT NULL CHECK (entry_type IN ('deposit','withdrawal','trade_allocation','trade_profit','trade_loss','fee','refund','demo_reset')),
  mode VARCHAR(8) NOT NULL CHECK (mode IN ('demo','live')),
  description VARCHAR(280) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_ledger_user_created ON ledger_entries(user_id, created_at DESC);

CREATE TABLE payment_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(32) UNIQUE NOT NULL,
  display_name VARCHAR(80) NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  sandbox_mode BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_code VARCHAR(32) NOT NULL REFERENCES payment_providers(code),
  external_ref VARCHAR(120) UNIQUE NOT NULL,
  idempotency_key VARCHAR(120) UNIQUE NOT NULL,
  payload_verified BOOLEAN NOT NULL DEFAULT FALSE,
  raw_event JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE deposits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  method VARCHAR(16) NOT NULL CHECK (method IN ('mpesa','crypto')),
  currency VARCHAR(8) NOT NULL CHECK (currency IN ('KES','USD','USDT','BTC','ETH')),
  network VARCHAR(40) NOT NULL DEFAULT '',
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  phone_number VARCHAR(24),
  deposit_address VARCHAR(128),
  tx_hash VARCHAR(128),
  provider_ref VARCHAR(80) UNIQUE NOT NULL,
  status VARCHAR(24) NOT NULL CHECK (status IN ('pending','awaiting_provider','confirmed','failed','cancelled')),
  sandbox_mode BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_deposits_user ON deposits(user_id, created_at DESC);

CREATE TABLE withdrawals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  method VARCHAR(16) NOT NULL CHECK (method IN ('mpesa','crypto')),
  currency VARCHAR(8) NOT NULL CHECK (currency IN ('KES','USD','USDT','BTC','ETH')),
  network VARCHAR(40) NOT NULL DEFAULT '',
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  fee_minor BIGINT NOT NULL DEFAULT 0 CHECK (fee_minor >= 0),
  destination VARCHAR(128) NOT NULL,
  provider_ref VARCHAR(80) UNIQUE NOT NULL,
  two_factor_confirmed BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(24) NOT NULL CHECK (status IN ('pending_review','processing','completed','failed','rejected')),
  sandbox_mode BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_withdrawals_user ON withdrawals(user_id, created_at DESC);

CREATE TABLE trading_bots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(64) NOT NULL,
  market VARCHAR(16) NOT NULL CHECK (market IN ('forex','crypto')),
  symbol VARCHAR(16) NOT NULL,
  mode VARCHAR(8) NOT NULL CHECK (mode IN ('demo','live')),
  strategy VARCHAR(32) NOT NULL,
  max_allocation_minor BIGINT NOT NULL CHECK (max_allocation_minor > 0),
  risk_per_trade_bps INT NOT NULL CHECK (risk_per_trade_bps BETWEEN 10 AND 1000),
  stop_loss_bps INT NOT NULL CHECK (stop_loss_bps BETWEEN 10 AND 2000),
  take_profit_bps INT NOT NULL CHECK (take_profit_bps BETWEEN 10 AND 5000),
  status VARCHAR(16) NOT NULL CHECK (status IN ('active','paused')),
  total_trades INT NOT NULL DEFAULT 0,
  realized_pnl_minor BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE trading_settings (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  default_mode VARCHAR(8) NOT NULL DEFAULT 'demo',
  max_open_positions INT NOT NULL DEFAULT 10,
  default_sl_bps INT NOT NULL DEFAULT 200,
  default_tp_bps INT NOT NULL DEFAULT 400,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE trading_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  market VARCHAR(16) NOT NULL,
  symbol VARCHAR(16) NOT NULL,
  action VARCHAR(8) NOT NULL CHECK (action IN ('BUY','SELL','HOLD')),
  entry_price_scaled BIGINT NOT NULL,
  stop_loss_scaled BIGINT NOT NULL,
  take_profit_scaled BIGINT NOT NULL,
  confidence_score INT NOT NULL CHECK (confidence_score BETWEEN 0 AND 100),
  explanation TEXT NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_signals_symbol_time ON trading_signals(symbol, generated_at DESC);

CREATE TABLE trading_positions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  mode VARCHAR(8) NOT NULL CHECK (mode IN ('demo','live')),
  market VARCHAR(16) NOT NULL CHECK (market IN ('forex','crypto')),
  symbol VARCHAR(16) NOT NULL,
  side VARCHAR(4) NOT NULL CHECK (side IN ('BUY','SELL')),
  quantity_scaled BIGINT NOT NULL CHECK (quantity_scaled > 0),
  entry_price_scaled BIGINT NOT NULL CHECK (entry_price_scaled > 0),
  stop_loss_scaled BIGINT NOT NULL DEFAULT 0,
  take_profit_scaled BIGINT NOT NULL DEFAULT 0,
  exit_price_scaled BIGINT,
  realized_pnl_minor BIGINT NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL CHECK (status IN ('open','closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  position_id UUID REFERENCES trading_positions(id),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  mode VARCHAR(8) NOT NULL,
  symbol VARCHAR(16) NOT NULL,
  side VARCHAR(4) NOT NULL,
  quantity_scaled BIGINT NOT NULL,
  price_scaled BIGINT NOT NULL,
  fee_minor BIGINT NOT NULL DEFAULT 0,
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE trade_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  position_id UUID NOT NULL REFERENCES trading_positions(id),
  mode VARCHAR(8) NOT NULL,
  symbol VARCHAR(16) NOT NULL,
  side VARCHAR(4) NOT NULL,
  realized_pnl_minor BIGINT NOT NULL,
  closed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE market_prices (
  symbol VARCHAR(16) NOT NULL,
  market VARCHAR(16) NOT NULL,
  price_scaled BIGINT NOT NULL,
  source VARCHAR(32) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (symbol, recorded_at)
);

CREATE TABLE risk_settings (
  id INT PRIMARY KEY DEFAULT 1,
  trading_paused BOOLEAN NOT NULL DEFAULT FALSE,
  mpesa_min_deposit_kes_minor BIGINT NOT NULL DEFAULT 10000,
  mpesa_max_withdrawal_kes_minor BIGINT NOT NULL DEFAULT 15000000,
  mpesa_withdrawal_fee_bps INT NOT NULL DEFAULT 100,
  crypto_withdrawal_fee_usd_minor BIGINT NOT NULL DEFAULT 250,
  max_leverage INT NOT NULL DEFAULT 20,
  announcement VARCHAR(400) NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title VARCHAR(100) NOT NULL,
  message VARCHAR(400) NOT NULL,
  category VARCHAR(24) NOT NULL,
  read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  subject VARCHAR(120) NOT NULL,
  category VARCHAR(24) NOT NULL,
  reference_id VARCHAR(80),
  message TEXT NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'open',
  admin_reply TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_users (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE RESTRICT,
  role VARCHAR(24) NOT NULL CHECK (role IN ('super_admin','finance_admin','compliance','support')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE admin_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_uid UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action VARCHAR(80) NOT NULL,
  target_type VARCHAR(40) NOT NULL,
  target_id VARCHAR(128) NOT NULL,
  details VARCHAR(500) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row-Level Security for Supabase / PostgreSQL multi-tenant isolation
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallet_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE ledger_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE trading_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE trading_bots ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE support_tickets ENABLE ROW LEVEL SECURITY;
