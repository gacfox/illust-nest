package model

import "time"

type APIKey struct {
	ID         uint       `gorm:"primaryKey" json:"id"`
	UserID     uint       `gorm:"index;not null" json:"user_id"`
	Name       string     `gorm:"type:varchar(100);not null" json:"name"`
	KeyHash    string     `gorm:"type:char(64);uniqueIndex;not null" json:"-"`
	KeyPrefix  string     `gorm:"type:varchar(20);not null" json:"key_prefix"`
	CreatedAt  time.Time  `json:"created_at"`
	LastUsedAt *time.Time `json:"last_used_at"`
	RevokedAt  *time.Time `gorm:"index" json:"revoked_at,omitempty"`
}
