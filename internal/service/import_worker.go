package service

import (
	"log"
	"sync"
	"sync/atomic"
	"time"
)

var sharedImportWorker = struct {
	once    sync.Once
	service atomic.Pointer[ImportService]
	wake    chan struct{}
}{
	wake: make(chan struct{}, 1),
}

// StartImportWorker attaches the current service and starts the sole process-
// wide worker. Repeated router Setup calls only replace the attachment and wake
// the existing worker; they never start another goroutine or recovery pass.
func StartImportWorker(importService *ImportService) {
	if importService == nil {
		return
	}
	sharedImportWorker.service.Store(importService)
	sharedImportWorker.once.Do(func() {
		if err := importService.importRepo.RecoverProcessing(); err != nil {
			log.Printf("failed to recover interrupted imports: %v", err)
		}
		go runImportWorker()
	})
	NotifyImportWorker()
}

func NotifyImportWorker() {
	select {
	case sharedImportWorker.wake <- struct{}{}:
	default:
	}
}

func runImportWorker() {
	for {
		importService := sharedImportWorker.service.Load()
		processed := false
		if importService != nil {
			var err error
			processed, err = importService.ProcessNext()
			if err != nil {
				log.Printf("import worker: %v", err)
				processed = false
			}
		}
		if processed {
			continue
		}
		select {
		case <-sharedImportWorker.wake:
		case <-time.After(time.Second):
		}
	}
}
