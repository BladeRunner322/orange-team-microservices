package domain

import (
	"testing"

	"github.com/google/uuid"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestNewLeaderboardEntry(t *testing.T) {
	rank, err := NewRank(2)
	require.NoError(t, err)
	score, err := NewScore(120)
	require.NoError(t, err)
	userID := uuid.New()

	entry := NewLeaderboardEntry(rank, userID, score)

	assert.Equal(t, rank, entry.Rank())
	assert.Equal(t, userID, entry.UserID())
	assert.Equal(t, score, entry.Score())
}
