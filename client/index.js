import React from 'react'

const h = React.createElement

const LIST_SERVICE = 'storyboard.list'
const MUTATE_SERVICE = 'storyboard.mutate'
const DELETE_SERVICE = 'storyboard.delete'

const STATUS_VALUES = ['draft', 'pending_generation', 'completed']
const CAMERA_VALUES = ['static', 'pan', 'tilt', 'dolly_in', 'dolly_out', 'tracking', 'handheld']

const STRINGS = {
  en: {
    title: 'Short-Drama Storyboard',
    dockTitle: 'Storyboard',
    loading: 'Loading storyboard…',
    saving: 'Syncing change…',
    empty: 'No shots yet. Ask the agent to create shots or add one below.',
    emptyFiltered: 'No shots match the selected filter.',
    refresh: 'Refresh',
    totalShots: 'Shots',
    totalDuration: 'Total Duration',
    filterAll: 'All',
    statusDraft: 'Draft',
    statusPending: 'Pending Gen',
    statusCompleted: 'Completed',
    cameraLabel: 'Camera',
    camera_static: 'Static',
    camera_pan: 'Pan',
    camera_tilt: 'Tilt',
    camera_dolly_in: 'Dolly In',
    camera_dolly_out: 'Dolly Out',
    camera_tracking: 'Tracking',
    camera_handheld: 'Handheld',
    shotNumber: 'Shot #',
    durationSeconds: 'Duration (s)',
    status: 'Status',
    visualDescription: 'Visual Description',
    dialogue: 'Dialogue',
    dialoguePlaceholder: 'Optional spoken line or voice-over',
    visualPlaceholder: 'Describe camera framing and action',
    addShot: 'Add Shot',
    deleteShot: 'Delete',
    deleteReason: 'Deleted from storyboard workbench panel',
    noDialogue: 'No dialogue',
    failed: 'Request failed',
    checkOperation: 'Check / Resume Operation',
    approvalWaiting:
      'Approval required: review and approve in the Host Approvals tab, then click Check / Resume Operation.',
    pendingBanner: 'Pending operation',
    debugTitle: 'Debug & Fault Simulation',
    debugHint: 'Trigger error, approval, and idempotency paths directly from the panel.',
    debugInvalid: 'Trigger Validation Error',
    debugMissing: 'Trigger Missing Shot (404)',
    debugApprovalDelete: 'Trigger Approval Delete',
    debugReplay: 'Inspect Last Operation',
    debugNoLastOp: 'No previous effect operation recorded yet.',
    debugNoShotToDelete: 'No shot available to delete; create one first.',
    debugReceiptPrefix: 'Debug output',
  },
  'zh-CN': {
    title: '短剧分镜管理',
    dockTitle: '短剧分镜',
    loading: '正在加载分镜…',
    saving: '正在同步修改…',
    empty: '暂无分镜。可在对话中让 Agent 新增分镜，或在下方直接添加。',
    emptyFiltered: '当前筛选条件下没有分镜。',
    refresh: '刷新',
    totalShots: '总镜头数',
    totalDuration: '总时长',
    filterAll: '全部',
    statusDraft: '草稿',
    statusPending: '待生成',
    statusCompleted: '已完成',
    cameraLabel: '运镜',
    camera_static: '固定',
    camera_pan: '横摇',
    camera_tilt: '俯仰',
    camera_dolly_in: '推镜',
    camera_dolly_out: '拉镜',
    camera_tracking: '跟拍',
    camera_handheld: '手持',
    shotNumber: '镜头号',
    durationSeconds: '时长（秒）',
    status: '状态',
    visualDescription: '画面描述',
    dialogue: '台词',
    dialoguePlaceholder: '选填：角色台词或旁白',
    visualPlaceholder: '描述景别、画面主体与动作',
    addShot: '新增分镜',
    deleteShot: '删除',
    deleteReason: '从工作台分镜面板发起删除',
    noDialogue: '无台词',
    failed: '请求失败',
    checkOperation: '查询 / 恢复操作',
    approvalWaiting: '需要审批：请前往宿主「审批」页面批准或拒绝，然后点击「查询 / 恢复操作」。',
    pendingBanner: '挂起操作',
    debugTitle: '调试与异常演练区',
    debugHint: '手动触发参数校验失败、目标不存在、删除审批与操作回执核对。',
    debugInvalid: '触发参数校验失败',
    debugMissing: '触发目标不存在 (404)',
    debugApprovalDelete: '触发删除审批流',
    debugReplay: '核对上一笔操作回执',
    debugNoLastOp: '尚未产生可查询的写操作回执。',
    debugNoShotToDelete: '当前没有可删除的分镜，请先新增一个镜头。',
    debugReceiptPrefix: '调试输出',
  },
}

function formatDuration(seconds) {
  const safe = typeof seconds === 'number' && Number.isFinite(seconds) ? seconds : 0
  const mins = Math.floor(safe / 60)
  const rem = Math.round((safe - mins * 60) * 100) / 100
  const secRaw = Number.isInteger(rem) ? String(rem) : rem.toFixed(1)
  const secText = rem < 10 ? `0${secRaw}` : secRaw
  return `${safe}s (${String(mins).padStart(2, '0')}:${secText})`
}

function statusLabel(t, status) {
  if (status === 'draft') return t.statusDraft
  if (status === 'pending_generation') return t.statusPending
  return t.statusCompleted
}

function cameraLabel(t, movement) {
  return t[`camera_${movement ?? 'static'}`] ?? movement ?? 'static'
}

const STYLES = {
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    padding: '14px',
    color: 'var(--agnes-text-primary, #111827)',
    fontFamily: 'system-ui, -apple-system, sans-serif',
    fontSize: '13px',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    flexWrap: 'wrap',
  },
  titleRow: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    margin: 0,
    fontSize: '16px',
    fontWeight: 600,
  },
  badge: {
    display: 'inline-block',
    padding: '2px 7px',
    borderRadius: '999px',
    fontSize: '11px',
    fontWeight: 600,
    background: 'var(--agnes-bg-subtle, #eef2ff)',
    color: 'var(--agnes-text-secondary, #374151)',
    border: '1px solid var(--agnes-line-primary, #d1d5db)',
  },
  metricsGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
    gap: '8px',
  },
  metricCard: {
    padding: '8px 10px',
    borderRadius: '8px',
    background: 'var(--agnes-bg-card, #f9fafb)',
    border: '1px solid var(--agnes-line-primary, #e5e7eb)',
  },
  metricLabel: {
    fontSize: '11px',
    color: 'var(--agnes-text-secondary, #6b7280)',
    marginBottom: '2px',
  },
  metricValue: {
    fontSize: '15px',
    fontWeight: 700,
  },
  toolbar: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    flexWrap: 'wrap',
  },
  filterGroup: {
    display: 'flex',
    gap: '4px',
    flexWrap: 'wrap',
  },
  button: {
    padding: '5px 10px',
    borderRadius: '6px',
    border: '1px solid var(--agnes-line-primary, #d1d5db)',
    background: 'var(--agnes-bg-control, #ffffff)',
    color: 'var(--agnes-text-primary, #111827)',
    cursor: 'pointer',
    fontSize: '12px',
  },
  primaryButton: {
    padding: '6px 12px',
    borderRadius: '6px',
    border: 'none',
    background: 'var(--agnes-button-primary-bg, #2563eb)',
    color: 'var(--agnes-button-primary-content, #ffffff)',
    cursor: 'pointer',
    fontSize: '12px',
    fontWeight: 600,
  },
  dangerButton: {
    padding: '4px 8px',
    borderRadius: '6px',
    border: '1px solid var(--agnes-status-danger-border, #fca5a5)',
    background: 'var(--agnes-status-danger-bg, #fef2f2)',
    color: 'var(--agnes-status-danger-text, #b91c1c)',
    cursor: 'pointer',
    fontSize: '12px',
  },
  alert: {
    padding: '8px 10px',
    borderRadius: '8px',
    border: '1px solid var(--agnes-status-danger-border, #fca5a5)',
    background: 'var(--agnes-status-danger-bg, #fef2f2)',
    color: 'var(--agnes-status-danger-text, #991b1b)',
    margin: 0,
  },
  pendingBox: {
    padding: '8px 10px',
    borderRadius: '8px',
    border: '1px solid var(--agnes-status-warning-border, #fcd34d)',
    background: 'var(--agnes-status-warning-bg, #fffbeb)',
    color: 'var(--agnes-status-warning-text, #92400e)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    flexWrap: 'wrap',
  },
  shotList: {
    listStyle: 'none',
    margin: 0,
    padding: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  shotCard: {
    padding: '10px',
    borderRadius: '8px',
    border: '1px solid var(--agnes-line-primary, #e5e7eb)',
    background: 'var(--agnes-bg-surface, #ffffff)',
    display: 'flex',
    flexDirection: 'column',
    gap: '6px',
  },
  shotTop: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '8px',
    flexWrap: 'wrap',
  },
  form: {
    padding: '10px',
    borderRadius: '8px',
    border: '1px solid var(--agnes-line-primary, #e5e7eb)',
    background: 'var(--agnes-bg-card, #f9fafb)',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  formRow: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
    gap: '8px',
  },
  input: {
    width: '100%',
    boxSizing: 'border-box',
    padding: '5px 8px',
    borderRadius: '6px',
    border: '1px solid var(--agnes-input-border, #d1d5db)',
    background: 'var(--agnes-input-surface, #ffffff)',
    color: 'var(--agnes-text-primary, #111827)',
    fontSize: '12px',
  },
  debugBox: {
    padding: '10px',
    borderRadius: '8px',
    border: '1px dashed var(--agnes-line-emphasis, #9ca3af)',
    background: 'var(--agnes-bg-subtle, #f3f4f6)',
  },
  pre: {
    margin: '8px 0 0',
    padding: '8px',
    borderRadius: '6px',
    border: '1px solid var(--agnes-line-primary, #d1d5db)',
    background: 'var(--agnes-bg-code, #f3f4f6)',
    color: 'var(--agnes-text-primary, #111827)',
    fontSize: '11px',
    overflowX: 'auto',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
  },
}

export function apply(ctx, config) {
  const services = ctx.profile.services
  const pendingKey = JSON.stringify([
    config.packageId ?? 'shortdrama-storyboard',
    config.binding,
    config.revision,
  ])

  ctx.locale.register('shortdrama-storyboard', {
    en: {
      'storyboard.home.title': STRINGS.en.dockTitle,
      'storyboard.panel.title': STRINGS.en.dockTitle,
    },
    'zh-CN': {
      'storyboard.home.title': STRINGS['zh-CN'].dockTitle,
      'storyboard.panel.title': STRINGS['zh-CN'].dockTitle,
    },
  })

  function readPending() {
    try {
      return JSON.parse(window.sessionStorage.getItem(pendingKey) ?? 'null')
    } catch {
      return null
    }
  }

  function StoryboardView() {
    const locale = React.useSyncExternalStore(ctx.locale.subscribe, () => ctx.locale.locale)
    const t = STRINGS[locale] ?? STRINGS.en

    const [snapshot, setSnapshot] = React.useState({
      pluginVersion: config.publicConfig?.pluginVersion ?? '0.2.0',
      revision: 0,
      shots: [],
      matchedCount: 0,
      summary: {
        totalShots: 0,
        totalDurationSeconds: 0,
        statusCounts: { draft: 0, pending_generation: 0, completed: 0 },
      },
    })
    const [statusFilter, setStatusFilter] = React.useState('all')
    const [shotNumberInput, setShotNumberInput] = React.useState('1')
    const [durationInput, setDurationInput] = React.useState('3')
    const [statusInput, setStatusInput] = React.useState('draft')
    const [cameraInput, setCameraInput] = React.useState('static')
    const [visualInput, setVisualInput] = React.useState('')
    const [dialogueInput, setDialogueInput] = React.useState('')

    const [busy, setBusy] = React.useState(true)
    const [error, setError] = React.useState('')
    const [pendingOp, setPendingOp] = React.useState(readPending)
    const [lastOp, setLastOp] = React.useState(null)
    const [debugOutput, setDebugOutput] = React.useState('')

    const live = React.useRef(false)
    const locked = React.useRef(false)

    const load = React.useCallback(async () => {
      const result = await services.query(LIST_SERVICE, {})
      if (!live.current) return
      setSnapshot(result)
      const nextNum =
        result.shots.length > 0
          ? Math.max(...result.shots.map((shot) => shot.shotNumber)) + 1
          : 1
      setShotNumberInput(String(nextNum))
    }, [])

    const runLocked = React.useCallback(async (work) => {
      if (locked.current) return
      locked.current = true
      setBusy(true)
      setError('')
      try {
        await work()
      } catch (err) {
        if (live.current) {
          setError(err instanceof Error ? err.message : t.failed)
        }
      } finally {
        locked.current = false
        if (live.current) setBusy(false)
      }
    }, [t.failed])

    const handleReceipt = React.useCallback(
      async (op, receipt) => {
        const final = ['completed', 'refused', 'cancelled'].includes(receipt.state)
        if (final) {
          window.sessionStorage.removeItem(pendingKey)
        }
        if (!live.current) return
        setLastOp({ ...op, state: receipt.state, code: receipt.code ?? null })
        if (final) {
          setPendingOp(null)
        }
        if (receipt.state === 'completed') {
          setVisualInput('')
          setDialogueInput('')
          await load()
        } else if (receipt.state === 'approval-required') {
          setError(t.approvalWaiting)
        } else {
          setError(`${t.failed}: ${receipt.state}${receipt.code ? ` (${receipt.code})` : ''}`)
        }
      },
      [load, t.approvalWaiting, t.failed],
    )

    const checkPending = React.useCallback(
      async (resume = false) => {
        const saved = readPending()
        if (!saved) return
        let receipt = await services.readOperation(saved.service, saved.operationId)
        if (resume && receipt.state === 'approval-required') {
          receipt = await services.effect(saved.service, saved.input, {
            operationId: saved.operationId,
          })
        }
        await handleReceipt(saved, receipt)
      },
      [handleReceipt],
    )

    React.useEffect(() => {
      live.current = true
      void runLocked(async () => {
        await checkPending(false)
        await load()
      })
      return () => {
        live.current = false
      }
    }, [checkPending, load, runLocked])

    function dispatchEffect(serviceName, input) {
      if (locked.current || readPending()) return
      const next = {
        service: serviceName,
        operationId: crypto.randomUUID(),
        input,
      }
      return runLocked(async () => {
        // Persist operation identity before dispatch so reopening recovers the same receipt.
        window.sessionStorage.setItem(pendingKey, JSON.stringify(next))
        setPendingOp(next)
        const receipt = await services.effect(serviceName, input, {
          operationId: next.operationId,
        })
        await handleReceipt(next, receipt)
      })
    }

    const blocked = busy || pendingOp !== null
    const visibleShots =
      statusFilter === 'all'
        ? snapshot.shots
        : snapshot.shots.filter((shot) => shot.status === statusFilter)

    const debugInspectLast = () =>
      runLocked(async () => {
        const target = pendingOp ?? lastOp
        if (!target) {
          setDebugOutput(t.debugNoLastOp)
          return
        }
        const receipt = await services.readOperation(target.service, target.operationId)
        if (live.current) {
          setDebugOutput(
            `${t.debugReceiptPrefix} (${target.service} / ${target.operationId}):\n${JSON.stringify(receipt, null, 2)}`,
          )
        }
      })

    const debugTriggerInvalid = () =>
      runLocked(async () => {
        const payload = {
          action: 'create',
          shotNumber: 99,
          visualDescription: 'Fault simulation: negative duration',
          durationSeconds: -5,
        }
        try {
          const receipt = await services.effect(MUTATE_SERVICE, payload, {
            operationId: crypto.randomUUID(),
          })
          if (live.current) {
            setDebugOutput(
              `${t.debugReceiptPrefix} (sent ${JSON.stringify(payload)}):\n${JSON.stringify(receipt, null, 2)}`,
            )
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          if (live.current) {
            setError(message)
            setDebugOutput(
              `${t.debugReceiptPrefix} (validation fault injected):\nPayload: ${JSON.stringify(payload)}\nHost rejection: ${message}`,
            )
          }
        }
      })

    const debugTriggerMissing = () =>
      runLocked(async () => {
        const payload = {
          action: 'update',
          id: 'shot-missing-404',
          status: 'completed',
        }
        try {
          const receipt = await services.effect(MUTATE_SERVICE, payload, {
            operationId: crypto.randomUUID(),
          })
          if (live.current) {
            setDebugOutput(
              `${t.debugReceiptPrefix} (sent ${JSON.stringify(payload)}):\n${JSON.stringify(receipt, null, 2)}`,
            )
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err)
          if (live.current) {
            setError(message)
            setDebugOutput(
              `${t.debugReceiptPrefix} (missing-shot fault injected):\nPayload: ${JSON.stringify(payload)}\nHost rejection: ${message}`,
            )
          }
        }
      })

    const debugTriggerDeleteApproval = () => {
      const target = snapshot.shots[0]
      if (!target) {
        setDebugOutput(t.debugNoShotToDelete)
        return
      }
      void dispatchEffect(DELETE_SERVICE, {
        id: target.id,
        shotNumber: target.shotNumber,
        reason: 'Debug panel approval-gated delete demonstration',
      })
    }

    return h(
      'section',
      { 'aria-label': t.title, style: STYLES.root },
      h(
        'header',
        { style: STYLES.header },
        h(
          'h2',
          { style: STYLES.titleRow },
          t.title,
          h('span', { style: STYLES.badge, 'data-testid': 'storyboard-version' }, `v${snapshot.pluginVersion}`),
          h('span', { style: STYLES.badge }, `rev ${snapshot.revision}`),
        ),
        h(
          'button',
          {
            type: 'button',
            style: STYLES.button,
            disabled: busy,
            onClick: () => void runLocked(load),
          },
          t.refresh,
        ),
      ),

      busy &&
        h(
          'p',
          { role: 'status', style: { margin: 0, color: 'var(--agnes-text-secondary, #6b7280)' } },
          snapshot.shots.length ? t.saving : t.loading,
        ),
      error && h('p', { role: 'alert', style: STYLES.alert }, error),

      pendingOp &&
        h(
          'div',
          { style: STYLES.pendingBox, 'data-testid': 'pending-operation-banner' },
          h(
            'span',
            null,
            `${t.pendingBanner}: ${pendingOp.service} (${pendingOp.operationId.slice(0, 8)}…)`,
          ),
          h(
            'button',
            {
              type: 'button',
              style: STYLES.button,
              disabled: busy,
              onClick: () => void runLocked(() => checkPending(true)),
            },
            t.checkOperation,
          ),
        ),

      h(
        'div',
        { style: STYLES.metricsGrid, 'data-testid': 'storyboard-summary' },
        h(
          'div',
          { style: STYLES.metricCard },
          h('div', { style: STYLES.metricLabel }, t.totalShots),
          h('div', { style: STYLES.metricValue }, String(snapshot.summary.totalShots)),
        ),
        h(
          'div',
          { style: STYLES.metricCard },
          h('div', { style: STYLES.metricLabel }, t.totalDuration),
          h(
            'div',
            { style: STYLES.metricValue, 'data-testid': 'total-duration' },
            formatDuration(snapshot.summary.totalDurationSeconds),
          ),
        ),
        h(
          'div',
          { style: STYLES.metricCard },
          h('div', { style: STYLES.metricLabel }, `${t.statusDraft} / ${t.statusPending} / ${t.statusCompleted}`),
          h(
            'div',
            { style: STYLES.metricValue },
            `${snapshot.summary.statusCounts.draft} / ${snapshot.summary.statusCounts.pending_generation} / ${snapshot.summary.statusCounts.completed}`,
          ),
        ),
      ),

      h(
        'div',
        { style: STYLES.toolbar },
        h(
          'div',
          { style: STYLES.filterGroup, role: 'group', 'aria-label': t.status },
          ...['all', ...STATUS_VALUES].map((value) =>
            h(
              'button',
              {
                key: value,
                type: 'button',
                style: {
                  ...STYLES.button,
                  fontWeight: statusFilter === value ? 700 : 400,
                  background:
                    statusFilter === value
                      ? 'var(--agnes-bg-selected, #dbeafe)'
                      : STYLES.button.background,
                },
                onClick: () => setStatusFilter(value),
              },
              value === 'all' ? t.filterAll : statusLabel(t, value),
            ),
          ),
        ),
      ),

      visibleShots.length > 0
        ? h(
            'ul',
            { style: STYLES.shotList, 'data-testid': 'shot-list' },
            ...visibleShots.map((shot) =>
              h(
                'li',
                { key: shot.id, style: STYLES.shotCard, 'data-shot-id': shot.id },
                h(
                  'div',
                  { style: STYLES.shotTop },
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: '6px' } },
                    h('strong', null, `#${String(shot.shotNumber).padStart(2, '0')}`),
                    h('span', { style: STYLES.badge }, `${shot.durationSeconds}s`),
                    h(
                      'span',
                      { style: STYLES.badge, 'data-testid': `camera-badge-${shot.shotNumber}` },
                      cameraLabel(t, shot.cameraMovement),
                    ),
                  ),
                  h(
                    'div',
                    { style: { display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' } },
                    h(
                      'select',
                      {
                        'aria-label': `${t.status} #${shot.shotNumber}`,
                        'data-field': 'status',
                        value: shot.status,
                        disabled: blocked,
                        style: { ...STYLES.input, width: 'auto' },
                        onChange: (event) => {
                          if (!blocked) {
                            void dispatchEffect(MUTATE_SERVICE, {
                              action: 'update',
                              id: shot.id,
                              status: event.currentTarget.value,
                            })
                          }
                        },
                      },
                      ...STATUS_VALUES.map((st) =>
                        h('option', { key: st, value: st }, statusLabel(t, st)),
                      ),
                    ),
                    h(
                      'select',
                      {
                        'aria-label': `${t.cameraLabel} #${shot.shotNumber}`,
                        'data-field': 'cameraMovement',
                        value: shot.cameraMovement ?? 'static',
                        disabled: blocked,
                        style: { ...STYLES.input, width: 'auto' },
                        onChange: (event) => {
                          if (!blocked) {
                            void dispatchEffect(MUTATE_SERVICE, {
                              action: 'update',
                              id: shot.id,
                              cameraMovement: event.currentTarget.value,
                            })
                          }
                        },
                      },
                      ...CAMERA_VALUES.map((cam) =>
                        h('option', { key: cam, value: cam }, cameraLabel(t, cam)),
                      ),
                    ),
                    h(
                      'button',
                      {
                        type: 'button',
                        style: STYLES.dangerButton,
                        disabled: blocked,
                        onClick: () => {
                          if (!blocked) {
                            void dispatchEffect(DELETE_SERVICE, {
                              id: shot.id,
                              shotNumber: shot.shotNumber,
                              reason: t.deleteReason,
                            })
                          }
                        },
                      },
                      t.deleteShot,
                    ),
                  ),
                ),
                h('div', { style: { fontWeight: 500 } }, shot.visualDescription),
                h(
                  'div',
                  { style: { color: 'var(--agnes-text-secondary, #6b7280)', fontSize: '12px' } },
                  `${t.dialogue}: ${shot.dialogue || t.noDialogue}`,
                ),
              ),
            ),
          )
        : !busy &&
            h(
              'p',
              { style: { color: 'var(--agnes-text-secondary, #6b7280)', margin: 0 } },
              snapshot.shots.length === 0 ? t.empty : t.emptyFiltered,
            ),

      h(
        'form',
        {
          style: STYLES.form,
          onSubmit(event) {
            event.preventDefault()
            if (blocked || !visualInput.trim()) return
            void dispatchEffect(MUTATE_SERVICE, {
              action: 'create',
              shotNumber: Number(shotNumberInput),
              visualDescription: visualInput.trim(),
              dialogue: dialogueInput.trim(),
              durationSeconds: Number(durationInput),
              status: statusInput,
              cameraMovement: cameraInput,
            })
          },
        },
        h('strong', null, t.addShot),
        h(
          'div',
          { style: STYLES.formRow },
          h(
            'label',
            null,
            t.shotNumber,
            h('input', {
              type: 'number',
              min: 1,
              max: 999,
              step: 1,
              value: shotNumberInput,
              disabled: blocked,
              style: STYLES.input,
              onInput: (event) => setShotNumberInput(event.currentTarget.value),
            }),
          ),
          h(
            'label',
            null,
            t.durationSeconds,
            h('input', {
              type: 'number',
              min: 0.5,
              max: 300,
              step: 0.5,
              value: durationInput,
              disabled: blocked,
              style: STYLES.input,
              onInput: (event) => setDurationInput(event.currentTarget.value),
            }),
          ),
          h(
            'label',
            null,
            t.status,
            h(
              'select',
              {
                value: statusInput,
                disabled: blocked,
                style: STYLES.input,
                onChange: (event) => setStatusInput(event.currentTarget.value),
              },
              ...STATUS_VALUES.map((st) =>
                h('option', { key: st, value: st }, statusLabel(t, st)),
              ),
            ),
          ),
          h(
            'label',
            null,
            t.cameraLabel,
            h(
              'select',
              {
                value: cameraInput,
                disabled: blocked,
                style: STYLES.input,
                onChange: (event) => setCameraInput(event.currentTarget.value),
              },
              ...CAMERA_VALUES.map((cam) =>
                h('option', { key: cam, value: cam }, cameraLabel(t, cam)),
              ),
            ),
          ),
        ),
        h(
          'label',
          null,
          t.visualDescription,
          h('input', {
            type: 'text',
            maxLength: 500,
            value: visualInput,
            placeholder: t.visualPlaceholder,
            disabled: blocked,
            style: STYLES.input,
            onInput: (event) => setVisualInput(event.currentTarget.value),
          }),
        ),
        h(
          'label',
          null,
          t.dialogue,
          h('input', {
            type: 'text',
            maxLength: 500,
            value: dialogueInput,
            placeholder: t.dialoguePlaceholder,
            disabled: blocked,
            style: STYLES.input,
            onInput: (event) => setDialogueInput(event.currentTarget.value),
          }),
        ),
        h(
          'button',
          {
            type: 'submit',
            style: STYLES.primaryButton,
            disabled: blocked || !visualInput.trim(),
          },
          t.addShot,
        ),
      ),

      h(
        'details',
        { style: STYLES.debugBox, 'data-testid': 'storyboard-debug-panel' },
        h('summary', { style: { cursor: 'pointer', fontWeight: 600 } }, t.debugTitle),
        h(
          'p',
          { style: { margin: '6px 0', fontSize: '12px', color: 'var(--agnes-text-secondary, #4b5563)' } },
          t.debugHint,
        ),
        h(
          'div',
          { style: { display: 'flex', gap: '6px', flexWrap: 'wrap' } },
          h(
            'button',
            {
              type: 'button',
              style: STYLES.button,
              disabled: busy,
              onClick: () => void debugTriggerInvalid(),
            },
            t.debugInvalid,
          ),
          h(
            'button',
            {
              type: 'button',
              style: STYLES.button,
              disabled: busy,
              onClick: () => void debugTriggerMissing(),
            },
            t.debugMissing,
          ),
          h(
            'button',
            {
              type: 'button',
              style: STYLES.dangerButton,
              disabled: blocked,
              onClick: () => debugTriggerDeleteApproval(),
            },
            t.debugApprovalDelete,
          ),
          h(
            'button',
            {
              type: 'button',
              style: STYLES.button,
              disabled: busy,
              onClick: () => void debugInspectLast(),
            },
            t.debugReplay,
          ),
        ),
        debugOutput && h('pre', { style: STYLES.pre, 'data-testid': 'debug-output' }, debugOutput),
      ),
    )
  }

  ctx.homeEntries.register({
    id: 'shortdrama-storyboard',
    icon: 'plugin',
    titleKey: 'storyboard.home.title',
    order: 50,
    placement: 'secondary',
    component: StoryboardView,
  })

  if (ctx.workbenchPanels?.register) {
    ctx.workbenchPanels.register({
      id: 'storyboard.panel',
      order: 40,
      edge: 'right',
      titleKey: 'storyboard.panel.title',
      icon: 'plugin',
      component: StoryboardView,
    })
  }
}
