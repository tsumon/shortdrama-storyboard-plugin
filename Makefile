.PHONY: setup build test dev verify-pack demo-hot-upgrade

AGH_SOURCE ?= /Users/mac/Developer/agnes-harness

setup:
	node "$(AGH_SOURCE)/templates/link-local.mjs" "$(CURDIR)"

build:
	npm run build

test: build
	node "$(AGH_SOURCE)/agnes.mjs" plugin test "$(CURDIR)"

dev:
	bash scripts/dev.sh

verify-pack:
	bash scripts/verify-pack.sh

demo-hot-upgrade:
	bash scripts/demo-hot-upgrade.sh
