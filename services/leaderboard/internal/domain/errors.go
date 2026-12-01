package domain

import "errors"

var (
	ErrInvalidRank       = errors.New("invalid rank")
	ErrInvalidScore      = errors.New("invalid score")
	ErrInvalidPeriodKind = errors.New("invalid period kind")
)
