# Short-Drama Storyboard Plugin (`shortdrama-storyboard`)

A TypeScript plugin for short-drama storyboard production workflows, featuring:

- **Agent Tools**: Create, query, update, and approval-gated delete of episode storyboard shots (shot number, visual description, dialogue, duration, status, and camera movement in `v0.2.0`).
- **Dual-Surface Workbench Panel**: A bilingual (`en` / `zh-CN`) sidebar page and session right-dock panel displaying the live shot list, total duration, status controls, quick-add form, and a built-in debug console for triggering error and approval paths.
- **Bidirectional Sync**: Agent tool calls and browser panel mutations share a single transactional, profile-scoped `OwnedStore`.
- **Approval-Gated Deletion**: Destructive delete operations are isolated behind dedicated tool and profile-service approval policies (`isDestructive: true`, `requiresApproval: 'always'`).
- **Hot Upgrade (`0.1.0` -> `0.2.0`) & Distribution Packaging**: Generation-pinned coexistence with bidirectional storage compatibility and clean-home `.tgz` verification.

> Detailed installation, launch, testing, design trade-offs, and live demo instructions will be expanded as each module lands.
