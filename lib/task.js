/**
 * Task creation for the trellis workflow trigger (`dsh_trellis_sun_task_create`).
 *
 * The model-facing create-task tool's write half: builds the task.json content
 * from the plugin's own conventions (`work-types.md` + `lib/state.js` tracks),
 * seeds the bundled artifact templates into the task dir, initializes the
 * project-level `.trellis/templates/` on first use, and — the piece most
 * hand-rolled task creation forgets — synchronously writes the runtime session
 * pointer(s) with `current_task`, so the per-turn breadcrumb, phase resolution
 * and Web chip see the new task immediately.
 *
 * Pure helpers here are unit-testable; every IO goes through the caller's
 * `ctx.fs` so sandbox / observation policy applies to each write.
 */

import fs from 'node:fs'
import path from 'node:path'
import { skillsRoot } from './skills.js'
import { checkGitCleanliness } from './git.js'
import {
  todayMmDd,
  validateSlug,
  SLUG_CHARSET,
  fallbackStage,
  stageOnTrack,
  stagePhase,
  TRACKS,
  activeTaskFromSession,
  activeTaskForSession,
} from './state.js'

/** The three work types the plugin routes (see skills/_templates/work-types.md). */
export const WORK_TYPES = ['feat', 'issue', 'refactor']

/**
 * Per-track execution modes (`work.mode` / `work.execution_lane`).
 *
 * This table is the SINGLE source of truth: both the create path
 * (`validateCreateArgs`) and the update path (`updateTaskRecord`) look here,
 * so a mode can never be valid on one path and invalid on the other.
 *
 * History: the modes used to be a hardcoded global `['quick', 'standard']`,
 * which silently made `refactor`'s documented `fastforward` lane impossible to
 * set (issue-12-08-fastforward-allowlist). A per-track table also keeps adding
 * a mode from widening every other track.
 */
export const MODE_BY_TRACK = {
  feat: ['quick', 'standard', 'deadline'],
  issue: ['quick', 'standard', 'deadline'],
  refactor: ['standard', 'fastforward', 'deadline'],
}

/** Every mode known to any track (the union) — used where the track is not yet known. */
export const ALL_MODES = [...new Set(Object.values(MODE_BY_TRACK).flat())]

/**
 * The modes allowed for a work type. Unknown tracks fall back to `standard`.
 * @param {string | null | undefined} workType feat | issue | refactor.
 * @returns {string[]}
 */
export function modesFor(workType) {
  return MODE_BY_TRACK[workType] || ['standard']
}

/**
 * The error message for an unsupported mode, generated from the same table so
 * the wording can never drift from the rule.
 * @param {string | null | undefined} workType the track (named in the message).
 * @param {string} mode the rejected value.
 * @returns {string}
 */
export function modeError(workType, mode) {
  return `mode 必须是 ${modesFor(workType).join(' | ')}（轨道 ${workType}；当前：${mode}）`
}

/** Statuses a fresh task may start in (planning is the workflow default). */
export const TASK_STATUSES = ['planning', 'in_progress', 'completed']

/** Valid statuses for granular task steps. */
export const STEP_STATUSES = ['pending', 'in_progress', 'verifying', 'blocked', 'completed']

/** Verification modes for a task step (ai = automated/model-run, human = manual approval gate). */
export const STEP_VERIFICATION_TYPES = ['none', 'ai', 'human']

/**
 * Validate an array of step definitions.
 * @param {unknown} steps
 * @returns {{ ok: true, steps: Array<object> } | { ok: false, error: string }}
 */
export function validateSteps(steps) {
  if (!Array.isArray(steps)) {
    return { ok: false, error: 'steps 必须是数组' }
  }
  const normalized = []
  const ids = new Set()
  for (let i = 0; i < steps.length; i++) {
    const item = steps[i]
    if (!item || typeof item !== 'object') {
      return { ok: false, error: `steps[${i}] 必须是对象` }
    }
    const id = item.id !== undefined && item.id !== null ? String(item.id).trim() : ''
    if (!id) {
      return { ok: false, error: `steps[${i}].id 不能为空` }
    }
    if (ids.has(id)) {
      return { ok: false, error: `steps 存在重复的 id: "${id}"` }
    }
    ids.add(id)

    const title = typeof item.title === 'string' ? item.title.trim() : ''
    if (!title) {
      return { ok: false, error: `steps[${i}].title 不能为空` }
    }
    const status = item.status ? String(item.status).trim() : 'pending'
    if (!STEP_STATUSES.includes(status)) {
      return { ok: false, error: `steps[${i}].status 必须是 ${STEP_STATUSES.join(' | ')} 之一（当前：${status}）` }
    }
    const step = {
      id,
      title,
      status,
    }
    if (item.spec && typeof item.spec === 'string' && item.spec.trim()) {
      step.spec = item.spec.trim()
    }
    if (Array.isArray(item.acceptance)) {
      const acceptance = item.acceptance.filter((a) => typeof a === 'string' && a.trim()).map((a) => a.trim())
      if (acceptance.length > 0) step.acceptance = acceptance
    }
    if (typeof item.verification === 'string') {
      const verification = item.verification.trim()
      if (!STEP_VERIFICATION_TYPES.includes(verification)) {
        return { ok: false, error: `steps[${i}].verification 必须是 ${STEP_VERIFICATION_TYPES.join(' | ')} 之一（当前：${verification}）` }
      }
      step.verification = verification
    }
    if (typeof item.verify === 'boolean') {
      step.verify = item.verify
    }
    if (typeof item.verified === 'boolean') {
      step.verified = item.verified
    }
    if (item.verifiedBy === 'ai' || item.verifiedBy === 'human') {
      step.verifiedBy = item.verifiedBy
    }
    if (item.verificationNotes && typeof item.verificationNotes === 'string' && item.verificationNotes.trim()) {
      step.verificationNotes = item.verificationNotes.trim()
    }
    if (item.blockedReason && typeof item.blockedReason === 'string' && item.blockedReason.trim()) {
      step.blockedReason = item.blockedReason.trim()
    }
    normalized.push(step)
  }
  return { ok: true, steps: normalized }
}

/**
 * Validate a single step update payload.
 * @param {unknown} update
 * @returns {{ ok: true, update: object } | { ok: false, error: string }}
 */
export function validateStepUpdate(update) {
  if (!update || typeof update !== 'object') {
    return { ok: false, error: 'step 更新参数必须是对象' }
  }
  const id = update.id !== undefined && update.id !== null ? String(update.id).trim() : ''
  if (!id) {
    return { ok: false, error: 'step.id 不能为空' }
  }
  const out = { id }
  if (update.status !== undefined) {
    const status = String(update.status).trim()
    if (!STEP_STATUSES.includes(status)) {
      return { ok: false, error: `step.status 必须是 ${STEP_STATUSES.join(' | ')} 之一（当前：${status}）` }
    }
    out.status = status
  }
  if (update.verification !== undefined) {
    const verification = String(update.verification).trim()
    if (!STEP_VERIFICATION_TYPES.includes(verification)) {
      return { ok: false, error: `step.verification 必须是 ${STEP_VERIFICATION_TYPES.join(' | ')} 之一（当前：${verification}）` }
    }
    out.verification = verification
  }
  if (typeof update.verified === 'boolean') {
    out.verified = update.verified
  }
  if (update.verifiedBy === 'ai' || update.verifiedBy === 'human') {
    out.verifiedBy = update.verifiedBy
  }
  if (update.verificationNotes !== undefined && typeof update.verificationNotes === 'string') {
    out.verificationNotes = update.verificationNotes.trim()
  }
  if (update.blockedReason !== undefined && typeof update.blockedReason === 'string') {
    out.blockedReason = update.blockedReason.trim()
  }
  if (
    out.status === undefined &&
    out.verification === undefined &&
    out.verified === undefined &&
    out.verifiedBy === undefined &&
    out.verificationNotes === undefined &&
    out.blockedReason === undefined
  ) {
    return { ok: false, error: 'step 更新必须至少包含 status、verification、verified、verifiedBy、verificationNotes 或 blockedReason 之一' }
  }
  return { ok: true, update: out }
}

/**
 * Effective verification requirement of a step, with the legacy `verify: true`
 * alias mapped onto the `ai` mode.
 * @param {object} step a step record (as persisted, or as updated).
 * @returns {'ai' | 'human' | 'none'}
 */
function verificationOf(step) {
  if (step.verification !== undefined) return step.verification
  return step.verify === true ? 'ai' : 'none'
}

/**
 * Whether a step carries a persisted human sign-off: the effective
 * verification mode is `human` and both `verified: true` and
 * `verifiedBy: 'human'` are present. Callers still need the user-facing
 * approval; this only classifies the stored record.
 * @param {object} step a step record.
 * @returns {boolean}
 */
function hasHumanSignoff(step) {
  return verificationOf(step) === 'human' && step.verified === true && step.verifiedBy === 'human'
}

/**
 * Steps in `nextSteps` that introduce a NEW human sign-off compared with
 * `existingSteps` (matched by id). A step already signed off before the write
 * needs no second approval; a repeated submission of the same sign-off is a
 * no-op here. Steps without `verification: 'human'` (ai/none/legacy alias) are
 * never returned.
 * @param {Array<object>|undefined} existingSteps persisted steps before the write.
 * @param {Array<object>|undefined} nextSteps steps that would be persisted.
 * @returns {Array<object>} the new sign-off steps (in nextSteps order).
 */
export function collectNewHumanSignoffs(existingSteps, nextSteps) {
  if (!Array.isArray(nextSteps)) return []
  const before = new Map()
  if (Array.isArray(existingSteps)) {
    for (const step of existingSteps) {
      if (step && typeof step === 'object' && step.id !== undefined) before.set(String(step.id), step)
    }
  }
  const out = []
  for (const step of nextSteps) {
    if (!step || typeof step !== 'object' || !hasHumanSignoff(step)) continue
    const previous = before.get(String(step.id))
    if (previous && hasHumanSignoff(previous)) continue
    out.push(step)
  }
  return out
}

/**
 * Ask the injected approval hook before a write that introduces human
 * sign-offs. A missing hook is fail-closed: a caller that bypasses the tool
 * layer must not silently persist a human self-certification. The hook runs
 * after every validation/gate and before the first write; a refusal returns
 * `ok: false` so the caller writes nothing.
 * @param {object} exec tool execution options ({ requestHumanApproval? }).
 * @param {Array<object>} steps the newly signed-off human steps.
 * @param {{ slug: string, title?: string, action: 'create' | 'update' }} context
 * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
 */
async function requireHumanApproval(exec, steps, context) {
  const hook = exec && typeof exec.requestHumanApproval === 'function' ? exec.requestHumanApproval : undefined
  const listed = steps.map((step) => `"${step.title}" (${step.id})`).join('、')
  if (hook === undefined) {
    return {
      ok: false,
      error: `[trellis/human_gate] 步骤 ${listed} 引入了新的人工验收签收，但当前写入路径没有可用的审批回调；已拒绝写入（未签收）`,
    }
  }
  let result
  try {
    result = await hook(steps, context)
  } catch (error) {
    return {
      ok: false,
      error: `[trellis/human_gate] 人工验收审批调用失败：${error && error.message ? error.message : String(error)}；未签收（未写盘）`,
    }
  }
  if (result && result.ok === true) return { ok: true }
  const error =
    result && typeof result.error === 'string' && result.error.trim() !== ''
      ? result.error
      : `[trellis/human_gate] 步骤 ${listed} 的人工验收未获批准；未签收（未写盘）`
  return { ok: false, error }
}

/**
 * Two-phase closing gate for a single step moving to `completed`.
 *
 * The requirement is read from the PERSISTED step (`current`), never from the
 * incoming update: a call that both lowers `verification` and completes would
 * otherwise waive the gate with the very field it is supposed to enforce.
 * `verified` must already be true in the persisted state (a prior call records
 * it) and must still be true after this update — so one call can neither
 * self-certify nor clear an existing certification while completing.
 * `verification: 'human'` additionally needs `verifiedBy: 'human'` on both
 * sides, hence a model can never sign off a human-approval gate by itself.
 * @param {object} current the persisted step.
 * @param {object} next the step after applying this update.
 * @returns {{ ok: true } | { ok: false, error: string }}
 */
function completionGate(current, next) {
  const required = verificationOf(current)
  const requiredAfter = verificationOf(next)
  if (required === 'human' || requiredAfter === 'human') {
    const ok =
      current.verified === true &&
      current.verifiedBy === 'human' &&
      next.verified === true &&
      next.verifiedBy === 'human'
    if (ok) return { ok: true }
    return {
      ok: false,
      error: `[trellis/human_gate] 步骤 "${current.title}" (${current.id}) 声明了人工验收要求 (verification: human)，在用户明确确认并持久化 verified: true + verifiedBy: 'human' 前禁止标记为 completed（同一次调用里写入或清除 verified 不算数）`,
    }
  }
  if (required === 'ai' || requiredAfter === 'ai') {
    if (current.verified === true && next.verified === true) return { ok: true }
    return {
      ok: false,
      error: `[trellis/verification_gate] 步骤 "${current.title}" (${current.id}) 声明了自动化验证要求 (verification: ai)，请先单独调用 dsh_trellis_sun_task_update 记录 verified: true 后再标记 completed（同一次调用里写入或清除 verified 不算数）`,
    }
  }
  return { ok: true }
}

/**
 * Apply a validated step update onto an existing step list.
 *
 * Two-phase commit is enforced: a step with a verification requirement can only
 * be marked `completed` when `verified === true` is ALREADY present in the
 * persisted state (recorded by a prior update call), and the requirement that
 * must be met is the one already persisted — see `completionGate`, which also
 * blocks clearing `verified` in the completing call. Neither rule can be waived
 * by the fields carried in the completing update itself.
 *
 * Verification subject (`verification`):
 *  - 'ai'    — model-run automated verification (verify: true is a legacy alias
 *              for this); marking `verified: true` is the model's own record.
 *  - 'human' — manual approval gate: `verified: true` REQUIRES `verifiedBy:
 *              'human'` (the human explicitly confirmed in the conversation),
 *              otherwise the model cannot self-certify the step.
 *  - 'none'  — no verification requirement; may go straight to completed.
 *
 * Blocked linkage: a step moved to `blocked` must carry a `blockedReason`
 * (either in this update or already persisted).
 * @param {Array<object>} existingSteps
 * @param {object} update validated step update
 * @returns {{ ok: true, steps: Array<object>, updated: object } | { ok: false, error: string }}
 */
export function applyStepUpdate(existingSteps, update) {
  if (!Array.isArray(existingSteps)) {
    return { ok: false, error: '当前任务尚未定义任何 steps 步骤列表' }
  }
  const index = existingSteps.findIndex((s) => String(s.id) === String(update.id))
  if (index === -1) {
    return { ok: false, error: `未找到 ID 为 "${update.id}" 的步骤` }
  }

  const current = existingSteps[index]
  const next = { ...current }

  // Verification mode resolution: an explicit `verification` wins over the
  // legacy `verify: true` alias (verify: true === verification: 'ai').
  const verification = update.verification !== undefined ? update.verification : verificationOf(current)

  if (update.verification !== undefined) {
    next.verification = update.verification
  }
  if (update.verified !== undefined) {
    // A human gate needs human sign-off even when this very call tries to lower
    // `verification` first: the persisted requirement is checked too, so the
    // gate cannot be waived with the field it is meant to enforce.
    const humanRequired = verification === 'human' || verificationOf(current) === 'human'
    if (update.verified === true && humanRequired && update.verifiedBy !== 'human') {
      return {
        ok: false,
        error: `[trellis/human_gate] 步骤 "${current.title}" (${current.id}) 声明了人工验收要求 (verification: human)，标记 verified: true 必须同时提供 verifiedBy: 'human'（用户在对话中的明确确认），禁止模型自证自签`,
      }
    }
    next.verified = update.verified === true
    if (update.verified === true) {
      next.verifiedBy = update.verifiedBy === 'human' ? 'human' : 'ai'
    }
  }
  if (update.verifiedBy !== undefined) {
    next.verifiedBy = update.verifiedBy
  }
  if (update.verificationNotes !== undefined) {
    next.verificationNotes = update.verificationNotes
  }
  if (update.blockedReason !== undefined) {
    next.blockedReason = update.blockedReason
  }

  if (update.status !== undefined) {
    if (update.status === 'completed') {
      const gate = completionGate(current, next)
      if (!gate.ok) return gate
    }
    if (update.status === 'blocked' && !next.blockedReason) {
      return {
        ok: false,
        error: `[trellis/steps_blocked] 步骤 "${current.title}" (${current.id}) 标记为 blocked 时必须提供 blockedReason 说明阻塞原因`,
      }
    }
    next.status = update.status
  }

  const updatedList = [...existingSteps]
  updatedList[index] = next
  return { ok: true, steps: updatedList, updated: next }
}

/**
 * Check whether all steps are cleanly completed and verified before closing a task.
 * @param {Array<object> | undefined} steps
 * @returns {{ ok: true } | { ok: false, error: string }}
 */
export function checkStepsCompletion(steps) {
  if (!Array.isArray(steps) || steps.length === 0) return { ok: true }
  const incomplete = []
  const unverified = []
  const blocked = []
  for (const st of steps) {
    if (st.status === 'blocked') {
      blocked.push(`${st.title || st.id}${st.blockedReason ? `（${st.blockedReason}）` : ''}`)
      continue
    }
    if (st.status !== 'completed') {
      incomplete.push(`${st.title || st.id} (${st.status || 'pending'})`)
    } else if (st.verify === true || st.verification === 'ai' || st.verification === 'human') {
      if (st.verified !== true) {
        unverified.push(`${st.title || st.id}`)
      } else if (st.verification === 'human' && st.verifiedBy !== 'human') {
        unverified.push(`${st.title || st.id}（人工验收未确认）`)
      }
    }
  }
  if (blocked.length > 0) {
    return { ok: false, error: `[trellis/steps_blocked] 以下步骤处于阻塞状态，禁止提前完结任务：${blocked.join('；')}` }
  }
  if (incomplete.length > 0) {
    return { ok: false, error: `[trellis/steps_incomplete] 仍有未完成的执行步骤：${incomplete.join('；')}，禁止提前完结任务` }
  }
  if (unverified.length > 0) {
    return { ok: false, error: `[trellis/steps_unverified] 以下步骤未通过质量验证：${unverified.join('；')}，禁止提前完结任务` }
  }
  return { ok: true }
}

/** Runtime session pointer file the deterministic picker prefers (lib/state.js activeTaskPointer). */
export const CANONICAL_SESSION_FILE = 'dsh-session.json'

/**
 * Slugify free text into a short-name fragment for slug derivation.
 * @param {string} value raw name / title.
 * @param {number} [max] max fragment length.
 * @returns {string} lowercase, hyphen-joined, filesystem-safe fragment.
 */
export function slugifyName(value, max = 32) {
  const out = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, max)
  return out || 'task'
}

/**
 * Derive today's slug `<work-type>-<mm-dd>-<name>`.
 * @param {string} workType feat | issue | refactor.
 * @param {string} name short name (or title) to slugify.
 * @param {string} [today] today's mm-dd (injected for tests).
 * @returns {string} e.g. "feat-08-15-billing-export".
 */
export function deriveSlug(workType, name, today = todayMmDd()) {
  return `${workType}-${today}-${slugifyName(name)}`
}

/**
 * Build the task.json content following the plugin's extension convention
 * (native `status` + `work` block, see skills/_templates/work-types.md).
 * @param {object} args { title, workType, mode?, status?, stage?, description? }.
 * @returns {object} serializable task.json body.
 */
export function buildTaskJson({ title, workType, mode = 'standard', status = 'planning', stage, description, steps, parentSlug }) {
  const task = {
    title: String(title || '').trim(),
    status,
    work: {
      type: workType,
      mode,
      stage: stage || fallbackStage(workType, status) || 'prd',
      execution_lane: mode,
    },
  }
  // Optional single-parent pointer. Absent/null is omitted entirely — absence
  // is equivalent to null on the read side (old tasks keep their original shape).
  if (parentSlug && typeof parentSlug === 'string' && parentSlug.trim()) {
    task.parentSlug = parentSlug.trim()
  }
  if (description && typeof description === 'string' && description.trim()) {
    task.description = description.trim()
  }
  if (Array.isArray(steps) && steps.length > 0) {
    task.steps = steps
  }
  return task
}

/**
 * Validate an optional parent-slug reference (the parent-child feature).
 *
 * This is a plain task-directory basename, NOT the strict
 * `<type>-<mm-dd>-<name>` convention: legacy slugs without a date segment stay
 * referenceable, while SLUG_CHARSET keeps the value filesystem-safe. `.` and
 * `..` are explicitly rejected. Absent (`undefined`) and explicit clear (`null`)
 * both normalize to `null`, so every downstream payload stays lossless-JSON
 * safe (no `undefined`).
 *
 * @param {unknown} value raw parentSlug from a tool argument / task.json.
 * @returns {{ ok: true, parentSlug: string | null } | { ok: false, error: string }}
 */
export function validateParentSlug(value) {
  if (value === undefined || value === null) return { ok: true, parentSlug: null }
  if (typeof value !== 'string') {
    return { ok: false, error: 'parentSlug 必须是字符串或 null' }
  }
  const slug = value.trim()
  if (!slug) {
    return { ok: false, error: 'parentSlug 不能为空字符串' }
  }
  if (slug === '.' || slug === '..') {
    return { ok: false, error: `非法 parentSlug：${slug}（不允许 . 或 ..）` }
  }
  if (!SLUG_CHARSET.test(slug)) {
    return { ok: false, error: `非法 parentSlug：${slug}（仅允许字母数字 . _ - 且 ≤120 字符）` }
  }
  return { ok: true, parentSlug: slug }
}

/**
 * List the bundled artifact template file names for a work type.
 * @param {string} workType feat | issue | refactor.
 * @returns {string[]} file names (never directories), empty when unknown type.
 */
export function artifactTemplateNames(workType) {
  const dir = path.join(skillsRoot, '_templates', workType)
  try {
    return fs.readdirSync(dir).filter((name) => {
      const full = path.join(dir, name)
      try {
        return fs.statSync(full).isFile()
      } catch {
        return false
      }
    })
  } catch {
    return []
  }
}

/**
 * Read a bundled artifact template's text.
 * @param {string} workType feat | issue | refactor.
 * @param {string} name template file name.
 * @returns {string} raw template content.
 */
export function readBundledTemplate(workType, name) {
  return fs.readFileSync(path.join(skillsRoot, '_templates', workType, name), 'utf8')
}

/**
 * Validate a task-creation request's shape: work type, status, stage, slug.
 * Pure decision — no IO. Returns either a normalized args object or an error.
 * @param {object} args the tool's raw arguments.
 * @returns {{ ok: true, args: object } | { ok: false, error: string }}
 */
export function validateCreateArgs(args) {
  const workType = typeof args.workType === 'string' ? args.workType.trim() : ''
  if (!WORK_TYPES.includes(workType)) {
    return { ok: false, error: `workType 必须是 ${WORK_TYPES.join(' | ')} 之一（当前：${workType || '（空）'}）` }
  }
  const mode = typeof args.mode === 'string' && args.mode ? args.mode : 'standard'
  if (!modesFor(workType).includes(mode)) {
    return { ok: false, error: modeError(workType, mode) }
  }
  // A deadline task starts in the writable段 on purpose: its plan is written
  // afterwards (see design.md §4). Everything else keeps planning as the default.
  const status =
    typeof args.status === 'string' && args.status
      ? args.status
      : mode === 'deadline'
        ? 'in_progress'
        : 'planning'
  if (!TASK_STATUSES.includes(status)) {
    return { ok: false, error: `status 必须是 ${TASK_STATUSES.join(' | ')} 之一（当前：${status}）` }
  }
  // deadline lives in the writable段 only (spec-delta 增量 2): combining it with
  // an explicit status=planning would hand back a task whose write tools are
  // trimmed while the breadcrumb tells the model to start coding.
  if (mode === 'deadline' && status === 'planning') {
    return {
      ok: false,
      error:
        'mode=deadline 不能与 status=planning 组合：deadline 任务必须处于写码阶段' +
        '（需要补规划请先用 standard 模式）',
    }
  }
  const title = typeof args.title === 'string' ? args.title.trim() : ''
  if (!title) {
    return { ok: false, error: 'title 不能为空' }
  }
  const stage = typeof args.stage === 'string' && args.stage ? args.stage : undefined
  if (stage && !stageOnTrack(workType, stage)) {
    const track = TRACKS[workType]
    const allowed = track ? track.stages.join(' | ') : ''
    return { ok: false, error: `stage 不在 ${workType} 轨道上（允许：${allowed}；当前：${stage}）` }
  }
  // status↔stage consistency (write-path hardening): a planning-typed stage
  // (feat prd/design; issue report/analyze; refactor scan/design)
  // is a read-only window and may never be created as in_progress — otherwise
  // the read-only guard would treat it as executing. See lib/state.js stagePhase.
  const effectiveStage = stage || fallbackStage(workType, status)
  if (status === 'in_progress' && stagePhase(workType, effectiveStage) === 'planning') {
    const track = TRACKS[workType]
    return {
      ok: false,
      error:
        `status=in_progress 与规划型阶段 "${effectiveStage}" 冲突：${workType} 的 ` +
        `${effectiveStage} 属规划期（只读，禁止写码）。请保持 status=planning 推进到设计批准，` +
        `或直接以写码阶段（如 ${track ? track.in_progress : '?'}）创建。`,
    }
  }
  const today = todayMmDd()
  const slug = typeof args.slug === 'string' && args.slug.trim() ? args.slug.trim() : undefined
  const resolvedSlug = slug || deriveSlug(workType, args.name || title, today)
  const check = validateSlug(resolvedSlug, workType, today)
  if (!check.valid) {
    return { ok: false, error: `slug 不合规：${check.reason}；建议 ${check.expected}` }
  }
  const parentRes = validateParentSlug(args.parentSlug)
  if (!parentRes.ok) return parentRes
  const parentSlug = parentRes.parentSlug
  let steps = undefined
  if (args.steps !== undefined) {
    const stepRes = validateSteps(args.steps)
    if (!stepRes.ok) return stepRes
    steps = stepRes.steps
  }
  return {
    ok: true,
    args: { ...args, workType, status, mode, title, stage, slug: resolvedSlug, parentSlug, steps },
  }
}

/**
 * Read an existing runtime session pointer file (or null) via ctx.fs.
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} absPath absolute pointer file path.
 * @returns {Promise<object | null>} parsed JSON, or null when absent/unreadable.
 */
export async function readPointerFile(dshFs, absPath) {
  try {
    const target = await dshFs.resolve(absPath)
    const info = await dshFs.stat(target)
    if (!info) return null
    const parsed = JSON.parse((await dshFs.readText(target)).replace(/^\uFEFF/, ''))
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

/**
 * Write one runtime session pointer file, preserving any existing fields
 * (platform, last_seen_at, current_run, …) and setting `current_task`.
 * `current_task` and `skipped` are mutually exclusive: writing a non-null
 * task clears any skip flag; writing skip (via skipTaskPointer) clears the
 * task pointer.
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} absPath pointer file path.
 * @param {string | null} currentTask the task dir reference (".trellis/tasks/<slug>") or null.
 * @param {object} [opts] { signal?, sandboxPolicy?, skipped? } — skipped=true also clears current_task.
 * @returns {Promise<void>}
 */
export async function writePointerFile(dshFs, absPath, currentTask, { signal, sandboxPolicy, skipped } = {}) {
  const existing = await readPointerFile(dshFs, absPath)
  let next = existing ? { ...existing } : {}
  if (skipped === true) {
    next.current_task = null
    next.skipped = true
  } else {
    next.current_task = currentTask
    if (currentTask) next.skipped = false
  }
  const target = await dshFs.resolve(absPath)
  await dshFs.writeText(target, JSON.stringify(next, null, 2), undefined, signal, sandboxPolicy)
}

/**
 * Mark a session as "skip the task workflow" (authorized to write without a
 * task). Writes `skipped: true` and clears `current_task` on the session's own
 * pointer file. Refuses when the session is bound to an active task.
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} root normalized project root.
 * @param {string | undefined} sessionId live session id.
 * @param {object} [opts] { signal?, sandboxPolicy? }.
 * @returns {Promise<{ ok: true, sessionFile: string, skipped: true } | { ok: false, error: string }>}
 */
export async function skipTaskPointer(dshFs, root, sessionId, opts = {}) {
  const runtimeDir = path.join(root, '.trellis', '.runtime', 'sessions')
  const name = `${sessionFileBasename(sessionId)}.json`
  const absPath = path.join(runtimeDir, name)
  const existing = await readPointerFile(dshFs, absPath)
  if (existing && typeof existing.current_task === 'string' && existing.current_task.length > 0) {
    return { ok: false, error: '当前会话已绑定活动任务，不能跳过任务；请先解除绑定或继续该任务' }
  }
  await writePointerFile(dshFs, absPath, null, { ...opts, skipped: true })
  return { ok: true, sessionFile: name, skipped: true }
}

/**
 * Clear a session's skip flag (returning it to the undecided/read-only state
 * without binding a task). Used by the unbind path when a skipped session is
 * re-bound to a task — writePointerFile already clears skipped when a task is
 * written, so this is a no-op safety export for the read path.
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} root normalized project root.
 * @param {string | undefined} sessionId live session id.
 * @param {object} [opts] { signal?, sandboxPolicy? }.
 * @returns {Promise<{ ok: true, sessionFile: string, skipped: false }>}
 */
export async function clearSkipPointer(dshFs, root, sessionId, opts = {}) {
  const runtimeDir = path.join(root, '.trellis', '.runtime', 'sessions')
  const name = `${sessionFileBasename(sessionId)}.json`
  const absPath = path.join(runtimeDir, name)
  const existing = await readPointerFile(dshFs, absPath)
  const next = existing ? { ...existing, current_task: null, skipped: false } : { current_task: null, skipped: false }
  const target = await dshFs.resolve(absPath)
  await dshFs.writeText(target, JSON.stringify(next, null, 2), undefined, opts.signal, opts.sandboxPolicy)
  return { ok: true, sessionFile: name, skipped: false }
}

/**
 * Sanitize a DSH session id into a filesystem-safe pointer file basename.
 * @param {string | undefined} sessionId live session id.
 * @returns {string} safe basename (without .json).
 */
export function sessionFileBasename(sessionId) {
  if (!sessionId) return 'dsh-session'
  const safe = String(sessionId).replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '')
  return safe || 'dsh-session'
}

/**
 * Create a Trellis task end-to-end: task dir + task.json, seeded artifact
 * templates, project-level `.trellis/templates/` init (first use), and the
 * runtime session pointer(s) bound to the new task. All writes go through the
 * caller's `ctx.fs` (sandbox/observation policy applies per write).
 *
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} root normalized project root (allowlist-matched).
 * @param {object} args normalized create args (see validateCreateArgs).
 * @param {object} [exec] tool execution context { signal?, sessionId? }.
 * @param {object} [sandboxPolicy] per-call policy from ctx.sandboxPolicy.resolve(exec).
 * @returns {Promise<{ ok: true, slug: string, taskDir: string, taskJson: object, sessionFiles: string[], seeded: string[], initialized: string[] } | { ok: false, error: string }>}
 */
export async function createTaskRecord(dshFs, root, args, exec = {}, sandboxPolicy) {
  const { slug, title, workType, status, mode, stage, parentSlug } = args
  const p = { tasksDir: path.join(root, '.trellis', 'tasks') }
  const taskDir = path.join(p.tasksDir, slug)
  const taskDirRel = `.trellis/tasks/${slug}`
  const signal = exec.signal

  // Refuse to clobber an existing task.
  const taskJsonAbs = path.join(taskDir, 'task.json')
  const taskJsonTarget = await dshFs.resolve(taskJsonAbs)
  const existing = await dshFs.stat(taskJsonTarget)
  if (existing) {
    return { ok: false, error: `任务已存在：${taskDirRel}/ — 请用 dsh-trellis-sun-continue 恢复，不要重建` }
  }

  const taskJson = buildTaskJson({
    title,
    workType,
    mode,
    status,
    stage,
    description: args.description,
    steps: args.steps,
    parentSlug,
  })

  // Human sign-offs in the initial steps need user approval BEFORE any write
  // (task.json, templates, runtime pointer) so a refusal leaves no trace.
  const newSignoffs = collectNewHumanSignoffs([], taskJson.steps)
  if (newSignoffs.length > 0) {
    const approval = await requireHumanApproval(exec, newSignoffs, { slug, title, action: 'create' })
    if (!approval.ok) return { ok: false, error: approval.error }
  }

  // 1. task.json (writeText creates parent dirs atomically).
  await dshFs.writeText(taskJsonTarget, JSON.stringify(taskJson, null, 2), undefined, signal, sandboxPolicy)

  // 2. Seed bundled artifact templates into the task dir (skip present files).
  const seeded = []
  for (const name of artifactTemplateNames(workType)) {
    const target = await dshFs.resolve(path.join(taskDir, name))
    const info = await dshFs.stat(target)
    if (info) continue
    await dshFs.writeText(target, readBundledTemplate(workType, name), undefined, signal, sandboxPolicy)
    seeded.push(name)
  }

  // 3. Project-level template init on first use (.trellis/templates/<type>/ + work-types.md).
  const initialized = []
  const tplTypeDir = path.join(root, '.trellis', 'templates', workType)
  for (const name of artifactTemplateNames(workType)) {
    const target = await dshFs.resolve(path.join(tplTypeDir, name))
    const info = await dshFs.stat(target)
    if (info) continue
    await dshFs.writeText(target, readBundledTemplate(workType, name), undefined, signal, sandboxPolicy)
    initialized.push(name)
  }
  const workTypesSrc = path.join(skillsRoot, '_templates', 'work-types.md')
  const workTypesTarget = await dshFs.resolve(path.join(root, '.trellis', 'templates', 'work-types.md'))
  if (fs.existsSync(workTypesSrc) && !(await dshFs.stat(workTypesTarget))) {
    await dshFs.writeText(workTypesTarget, fs.readFileSync(workTypesSrc, 'utf8'), undefined, signal, sandboxPolicy)
    initialized.push('work-types.md')
  }

  // 4. Runtime session pointer: write ONLY the creating session's own pointer file
  //    when a session id is known. Do NOT dual-write to CANONICAL_SESSION_FILE,
  //    so other sessions are never cross-pollinated or hijacked.
  const runtimeDir = path.join(root, '.trellis', '.runtime', 'sessions')
  const sessionFiles = []
  if (exec.sessionId) {
    const perSession = path.join(runtimeDir, `${sessionFileBasename(exec.sessionId)}.json`)
    await writePointerFile(dshFs, perSession, taskDirRel, { signal, sandboxPolicy })
    sessionFiles.push(`${sessionFileBasename(exec.sessionId)}.json`)
  } else {
    const canonical = path.join(runtimeDir, CANONICAL_SESSION_FILE)
    await writePointerFile(dshFs, canonical, taskDirRel, { signal, sandboxPolicy })
    sessionFiles.push(CANONICAL_SESSION_FILE)
  }

  return { ok: true, slug, taskDir: taskDirRel, taskJson, sessionFiles, seeded, initialized }
}

/**
 * Bind a session to a task by writing ONLY that session's own pointer file
 * (`<sessionFileBasename(sessionId)>.json`). Other sessions' pointer files and
 * the canonical `dsh-session.json` are never touched — unless the session has
 * no id, in which case the canonical file IS this session's pointer. The
 * caller must verify the task exists before calling (the route does).
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} root normalized project root.
 * @param {string | undefined} sessionId live session id.
 * @param {string} taskDirRel the task dir reference (".trellis/tasks/<slug>").
 * @param {object} [opts] { signal?, sandboxPolicy? } forwarded to writeText.
 * @returns {Promise<string>} the pointer file basename written.
 */
export async function bindTaskPointer(dshFs, root, sessionId, taskDirRel, opts = {}) {
  const runtimeDir = path.join(root, '.trellis', '.runtime', 'sessions')
  const name = `${sessionFileBasename(sessionId)}.json`
  await writePointerFile(dshFs, path.join(runtimeDir, name), taskDirRel, opts)
  return name
}

/**
 * Unbind a session from its task by writing `current_task: null` to the
 * session's own pointer file. The file stays (platform fields like
 * last_seen_at are preserved) but no longer carries an active-task pointer,
 * so `activeTaskForSession` treats it as an explicit unbound state.
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} root normalized project root.
 * @param {string | undefined} sessionId live session id.
 * @param {object} [opts] { signal?, sandboxPolicy? } forwarded to writeText.
 * @returns {Promise<string>} the pointer file basename written.
 */
export async function unbindTaskPointer(dshFs, root, sessionId, opts = {}) {
  const runtimeDir = path.join(root, '.trellis', '.runtime', 'sessions')
  const name = `${sessionFileBasename(sessionId)}.json`
  await writePointerFile(dshFs, path.join(runtimeDir, name), null, opts)
  return name
}

/**
 * Bind a session to an EXISTING task after validating both the slug and the
 * task itself. All checks run BEFORE any write, so a rejected bind never
 * touches the session pointer:
 *   1. slug charset (SLUG_CHARSET — no separators, 1..120 chars);
 *   2. slug must be a DIRECT child of `.trellis/tasks/` (dots are legal in the
 *      charset, so `path.relative` is an independent guard);
 *   3. `.trellis/tasks/<slug>/task.json` must exist and be parseable;
 *   4. malformed status is rejected; completed tasks are read-only and cannot
 *      become a session's active task.
 *
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} root normalized project root.
 * @param {string | undefined} sessionId live session id.
 * @param {string} slug task directory basename.
 * @param {object} [opts] { signal?, sandboxPolicy? } forwarded to bindTaskPointer.
 * @returns {Promise<{ ok: true, taskJson: object, sessionFile: string } | { ok: false, error: string }>}
 */
export async function bindSessionToExistingTask(dshFs, root, sessionId, slug, opts = {}) {
  const safeSlug = typeof slug === 'string' ? slug.trim() : ''
  if (!safeSlug) {
    return { ok: false, error: '任务 slug 不能为空' }
  }
  if (!SLUG_CHARSET.test(safeSlug)) {
    return { ok: false, error: `非法任务 slug：${safeSlug}（仅允许字母数字 . _ - 且 ≤120 字符）` }
  }
  const tasksDir = path.join(root, '.trellis', 'tasks')
  const taskDir = path.join(tasksDir, safeSlug)
  const relativeToTasks = path.relative(tasksDir, taskDir)
  if (
    safeSlug === '.' ||
    safeSlug === '..' ||
    relativeToTasks !== safeSlug ||
    relativeToTasks.includes(path.sep)
  ) {
    return { ok: false, error: `非法任务 slug：${safeSlug}` }
  }

  const taskJsonTarget = await dshFs.resolve(path.join(taskDir, 'task.json'))
  const info = await dshFs.stat(taskJsonTarget)
  if (!info) {
    return { ok: false, error: `任务不存在：.trellis/tasks/${safeSlug}` }
  }
  let taskJson
  try {
    taskJson = JSON.parse((await dshFs.readText(taskJsonTarget)).replace(/^\uFEFF/, ''))
  } catch {
    taskJson = null
  }
  if (!taskJson || typeof taskJson !== 'object') {
    return { ok: false, error: `任务数据无法解析：.trellis/tasks/${safeSlug}/task.json` }
  }
  if (typeof taskJson.status !== 'string' || !TASK_STATUSES.includes(taskJson.status)) {
    return { ok: false, error: `任务数据缺少合法 status：.trellis/tasks/${safeSlug}/task.json` }
  }
  if (taskJson.status === 'completed') {
    return { ok: false, error: `任务已完成：.trellis/tasks/${safeSlug} — 完成/归档任务只读，不能绑定` }
  }

  const sessionFile = await bindTaskPointer(dshFs, root, sessionId, `.trellis/tasks/${safeSlug}`, opts)
  return { ok: true, taskJson, sessionFile }
}

/**
 * Find the active task slug for a session (or project-wide deterministic pick when no sessionId).
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} root normalized project root.
 * @param {string | undefined} sessionId live session id.
 * @returns {Promise<string | null>} active task slug or null.
 */
export async function findActiveTaskSlug(dshFs, root, sessionId) {
  const runtimeDir = path.join(root, '.trellis', '.runtime', 'sessions')
  try {
    const dirTarget = await dshFs.resolve(runtimeDir)
    const entries = await dshFs.listDir(dirTarget)
    const parsed = []
    for (const entry of entries) {
      if (!entry.name || !entry.name.endsWith('.json')) continue
      try {
        const text = await dshFs.readText(entry.target)
        const { taskDir } = activeTaskFromSession(JSON.parse(text.replace(/^\uFEFF/, '')))
        parsed.push({ name: entry.name, taskDir: taskDir || null })
      } catch {
        parsed.push({ name: entry.name, taskDir: null })
      }
    }
    const picked = activeTaskForSession(parsed, sessionId ? `${sessionFileBasename(sessionId)}.json` : undefined)
    if (!picked) return null
    return picked.replace(/\\/g, '/').split('/').filter(Boolean).pop() || null
  } catch {
    return null
  }
}

/**
 * Validate a task-update request's shape: status, stage, mode, title, description, slug.
 * Pure decision — no IO. Returns either a normalized args object or an error.
 * @param {object} args the tool's raw arguments.
 * @returns {{ ok: true, args: object } | { ok: false, error: string }}
 */
export function validateUpdateArgs(args) {
  if (!args || typeof args !== 'object') {
    return { ok: false, error: '参数必须是对象' }
  }
  const slug = typeof args.slug === 'string' && args.slug.trim() ? args.slug.trim() : undefined
  const status = typeof args.status === 'string' && args.status.trim() ? args.status.trim() : undefined
  if (status && !TASK_STATUSES.includes(status)) {
    return { ok: false, error: `status 必须是 ${TASK_STATUSES.join(' | ')} 之一（当前：${status}）` }
  }
  const mode = typeof args.mode === 'string' && args.mode.trim() ? args.mode.trim() : undefined
  // The work type lives in task.json, which this pure shape check cannot read,
  // so only the union of all modes is enforced here; updateTaskRecord re-checks
  // against the task's own track (single source: MODE_BY_TRACK).
  if (mode && !ALL_MODES.includes(mode)) {
    return { ok: false, error: `mode 必须是 ${ALL_MODES.join(' | ')} 之一（当前：${mode}）` }
  }
  const title = typeof args.title === 'string' ? args.title.trim() : undefined
  if (title !== undefined && !title) {
    return { ok: false, error: 'title 不能为空字符串' }
  }
  const stage = typeof args.stage === 'string' && args.stage.trim() ? args.stage.trim() : undefined
  const description = typeof args.description === 'string' ? args.description : undefined
  const modifiedFiles = Array.isArray(args.modified_files)
    ? args.modified_files.filter((f) => typeof f === 'string' && f.trim()).map((f) => f.trim())
    : undefined

  let steps = undefined
  if (args.steps !== undefined) {
    const stepRes = validateSteps(args.steps)
    if (!stepRes.ok) return stepRes
    steps = stepRes.steps
  }
  let stepUpdate = undefined
  if (args.step !== undefined) {
    const stepUpRes = validateStepUpdate(args.step)
    if (!stepUpRes.ok) return stepUpRes
    stepUpdate = stepUpRes.update
  }
  let parentSlug = undefined
  if (args.parentSlug !== undefined) {
    const parentRes = validateParentSlug(args.parentSlug)
    if (!parentRes.ok) return parentRes
    parentSlug = parentRes.parentSlug
  }

  if (
    !slug &&
    !status &&
    !mode &&
    !title &&
    !stage &&
    description === undefined &&
    steps === undefined &&
    stepUpdate === undefined &&
    parentSlug === undefined
  ) {
    return {
      ok: false,
      error: '至少需要指定一项要更新的字段（status、stage、mode、title、description、steps、step、parentSlug）',
    }
  }

  const { force: _droppedForce, ...safeArgs } = args

  return {
    ok: true,
    args: {
      ...safeArgs,
      slug,
      status,
      mode,
      title,
      stage,
      description,
      modified_files: modifiedFiles,
      steps,
      step: stepUpdate,
      parentSlug,
    },
  }
}

/**
 * Update an existing Trellis task's task.json, validate stage against workType track,
 * and ensure the current session is bound to it.
 *
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} root normalized project root (allowlist-matched).
 * @param {object} args normalized update args (see validateUpdateArgs).
 * @param {object} [exec] tool execution context { signal?, sessionId? }.
 * @param {object} [sandboxPolicy] per-call policy from ctx.sandboxPolicy.resolve(exec).
 * @returns {Promise<{ ok: true, slug: string, taskDir: string, taskJson: object, boundSessionFile: null } | { ok: false, error: string }>}
 */
export async function updateTaskRecord(dshFs, root, args, exec = {}, sandboxPolicy) {
  const signal = exec.signal
  let slug = args.slug
  if (!slug) {
    slug = await findActiveTaskSlug(dshFs, root, exec.sessionId)
    if (!slug) {
      return { ok: false, error: '未指定 slug 且当前 session 未绑定任何活动任务' }
    }
  }
  // Path safety on the write path: `slug` becomes the single directory segment
  // `.trellis/tasks/<slug>`, and both sources are caller-controlled (an explicit
  // argument, or a session pointer file). A separator or a `.`/`..` segment
  // would aim the task.json read/write below at an arbitrary path outside the
  // task directory. The naming convention (`validateSlug`) is deliberately NOT
  // enforced here, so legacy task dirs stay updatable.
  if (!SLUG_CHARSET.test(slug)) {
    return {
      ok: false,
      error: `slug 必须是单个目录名：仅允许字母数字 . _ - 且 ≤120 字符、不得为 "." / ".."（当前：${slug}）`,
    }
  }

  const taskDir = path.join(root, '.trellis', 'tasks', slug)
  const taskDirRel = `.trellis/tasks/${slug}`
  const taskJsonAbs = path.join(taskDir, 'task.json')
  const taskJsonTarget = await dshFs.resolve(taskJsonAbs)
  const stat = await dshFs.stat(taskJsonTarget)
  if (!stat) {
    return { ok: false, error: `任务不存在：${taskDirRel}/task.json` }
  }

  let taskJson
  try {
    const raw = await dshFs.readText(taskJsonTarget)
    taskJson = JSON.parse(raw.replace(/^\uFEFF/, ''))
  } catch (err) {
    return { ok: false, error: `读取或解析 task.json 失败：${err.message}` }
  }

  if (!taskJson || typeof taskJson !== 'object') {
    taskJson = {}
  }

  // Work type determination
  const workType =
    (taskJson.work && typeof taskJson.work.type === 'string' && taskJson.work.type) ||
    slug.split('-')[0] ||
    'feat'

  // Mode guard: the track is only known now, so the per-track rule is applied
  // here (validateUpdateArgs could only check the union).
  if (args.mode !== undefined) {
    if (!modesFor(workType).includes(args.mode)) {
      return { ok: false, error: modeError(workType, args.mode) }
    }
    // A completed task's mode is read-only: otherwise task_update could drag a
    // finished task back into a writable段 and slip past the archive-time git
    // cleanliness check.
    const currentMode =
      taskJson.work && typeof taskJson.work.mode === 'string' ? taskJson.work.mode : null
    if (taskJson.status === 'completed' && args.mode !== currentMode) {
      return {
        ok: false,
        error: '已完成任务的 mode 只读：请先把 status 改回 in_progress，再变更执行模式',
      }
    }
  }
  // deadline and planning are mutually exclusive (spec-delta 增量 2「禁止混合态」):
  // a deadline task must live in the writable段. An explicit status=planning would
  // otherwise produce a task whose breadcrumb says "do it now" while write/edit are
  // still trimmed by PLANNING_TRIM — the exact opposite of the mode's promise.
  if (args.mode === 'deadline' && args.status === 'planning') {
    return {
      ok: false,
      error:
        'mode=deadline 不能与 status=planning 组合：deadline 任务必须处于写码阶段' +
        '（需要补规划请先用 standard 模式）',
    }
  }
  // deadline in-place upgrade: switching just the mode implies entering the
  // writable段, so the status follows instead of staying planning. A COMPLETED
  // task is exempt: re-asserting the same mode must never resurrect it into
  // in_progress (the mode lock above only fires when the mode actually changes).
  if (args.mode === 'deadline' && args.status === undefined && taskJson.status !== 'completed') {
    args = { ...args, status: 'in_progress' }
  }

  // If stage is provided, validate against workType track
  if (args.stage) {
    if (!stageOnTrack(workType, args.stage)) {
      const track = TRACKS[workType]
      const allowed = track ? track.stages.join(' | ') : ''
      return { ok: false, error: `stage 不在 ${workType} 轨道上（允许：${allowed}；当前：${args.stage}）` }
    }
  }

  // status↔stage consistency (write-path hardening), validated against the
  // MERGED state so an update flipping only status or only stage is still
  // caught: a planning-typed stage (read-only window) may never be stored
  // with status=in_progress. See lib/state.js stagePhase.
  const mergedStatus = args.status !== undefined ? args.status : taskJson.status
  let mergedStage =
    args.stage !== undefined
      ? args.stage
      : taskJson.work && typeof taskJson.work.stage === 'string'
        ? taskJson.work.stage
        : fallbackStage(workType, mergedStatus)

  // deadline in-place upgrade (stage half): a planning-typed stage would be
  // rejected by the consistency check below, so promote it to the track's first
  // writable stage instead — the mode change IS the authorization to write.
  // A completed task is never promoted: its stage is display-only history and
  // rewriting it to impl would claim work that may never have happened.
  if (
    args.mode === 'deadline' &&
    args.stage === undefined &&
    mergedStatus !== 'completed' &&
    stagePhase(workType, mergedStage) === 'planning'
  ) {
    const track = TRACKS[workType]
    if (track) {
      mergedStage = track.in_progress
      args = { ...args, stage: mergedStage }
    }
  }

  if (mergedStatus === 'in_progress' && stagePhase(workType, mergedStage) === 'planning') {
    const track = TRACKS[workType]
    return {
      ok: false,
      error:
        `status=in_progress 与规划型阶段 "${mergedStage}" 冲突：${workType} 的 ` +
        `${mergedStage} 属规划期（只读）。请先推进到写码阶段（如 ${track ? track.in_progress : '?'}）再写 in_progress。`,
    }
  }

  // The deadline/planning exclusivity must also hold for a STATUS-ONLY update
  // (review R8): without this, `task_update({status:'planning'})` could park a
  // deadline task in a planning status, producing the same mixed state the
  // create/update paths above already refuse.
  const mergedMode =
    args.mode !== undefined
      ? args.mode
      : taskJson.work && typeof taskJson.work.mode === 'string'
        ? taskJson.work.mode
        : 'standard'
  if (mergedMode === 'deadline' && mergedStatus === 'planning') {
    return {
      ok: false,
      error:
        'mode=deadline 的任务不能置为 status=planning：需要补规划请先把 mode 改回 standard',
    }
  }

  // Apply updates
  if (args.title !== undefined) {
    taskJson.title = args.title
  }
  if (args.status !== undefined) {
    taskJson.status = args.status
  }
  if (!taskJson.work || typeof taskJson.work !== 'object') {
    taskJson.work = { type: workType }
  }
  if (args.mode !== undefined) {
    taskJson.work.mode = args.mode
    taskJson.work.execution_lane = args.mode
  }
  if (args.stage !== undefined) {
    taskJson.work.stage = args.stage
  }
  if (args.description !== undefined) {
    if (args.description.trim()) {
      taskJson.description = args.description.trim()
    } else {
      delete taskJson.description
    }
  }
  // Optional single-parent pointer: a string sets it, null clears it entirely
  // (absence is equivalent to null on the read side, keeping JSON lossless).
  if (args.parentSlug !== undefined) {
    if (args.parentSlug) {
      taskJson.parentSlug = args.parentSlug
    } else {
      delete taskJson.parentSlug
    }
  }

  // The steps list as persisted BEFORE this call: the completion gate below
  // evaluates it too, because a whole-list replacement may shrink (or empty) the
  // list and thereby erase unfinished work in the very call that closes the task.
  const storedSteps = taskJson.steps

  // Apply steps replacement if provided (batch init / reset)
  if (args.steps !== undefined) {
    taskJson.steps = args.steps
  }

  // Apply single step update if provided (incremental advance)
  if (args.step !== undefined) {
    const applyRes = applyStepUpdate(taskJson.steps, args.step)
    if (!applyRes.ok) {
      return { ok: false, error: applyRes.error }
    }
    taskJson.steps = applyRes.steps
  }

  // If updating to status='completed', enforce steps completion gate and git cleanliness check
  let gitCheck = null
  if (args.status === 'completed') {
    // A replacement list must not be able to launder unfinished steps: the
    // PERSISTED list has to be clean before it may be replaced. A single `step`
    // update is exempt — completing the last step in one call is legitimate.
    if (args.steps !== undefined) {
      const storedGate = checkStepsCompletion(storedSteps)
      if (!storedGate.ok) {
        return { ok: false, error: storedGate.error }
      }
    }
    const gateCheck = checkStepsCompletion(taskJson.steps)
    if (!gateCheck.ok) {
      return { ok: false, error: gateCheck.error }
    }
    gitCheck = await checkGitCleanliness(root, { modifiedFiles: args.modified_files, action: 'complete' })
    if (!gitCheck.clean && gitCheck.error) {
      return { ok: false, error: gitCheck.error }
    }
  }

  // Human sign-offs are a user decision: ask only after every validation and
  // completion/git gate has passed, and before the single task.json write.
  const newSignoffs = collectNewHumanSignoffs(storedSteps, taskJson.steps)
  if (newSignoffs.length > 0) {
    const approval = await requireHumanApproval(exec, newSignoffs, {
      slug,
      title: taskJson.title || '',
      action: 'update',
    })
    if (!approval.ok) return { ok: false, error: approval.error }
  }

  // Write updated task.json
  await dshFs.writeText(taskJsonTarget, JSON.stringify(taskJson, null, 2), undefined, signal, sandboxPolicy)

  // Updating task data is not a binding operation. In particular, an old
  // in-flight update must not undo a newer create/bind/unbind in this session.
  // Keep the legacy result field, but only explicit binding paths write pointers.
  const boundSessionFile = null

  return {
    ok: true,
    slug,
    taskDir: taskDirRel,
    taskJson,
    boundSessionFile,
    gitCheck: gitCheck ? { scoped: Array.isArray(args.modified_files) && args.modified_files.length > 0, warning: gitCheck.warning || null } : null,
  }
}

/**
 * Cascade a child task's status change up to its parent, writing the parent's
 * task.json directly. This is the ONLY allowed write path for the parent-child
 * feature besides the update handler itself — `buildBoard` stays pure-read.
 *
 * Rules:
 *   - invalid / self / missing (archived) parent → skip, no write;
 *   - any sibling `in_progress` → parent `status=in_progress`, advancing a
 *     planning-typed stage to the track's first writable stage;
 *   - all siblings `completed` → parent `status=completed` with a freshly
 *     rewritten completed step set so `checkStepsCompletion` passes;
 *   - an already-completed parent stays untouched (no status/steps rewrite);
 *   - no git-cleanliness gate here: internal direct write must not be blocked
 *     by unrelated worktree changes.
 *
 * @param {import('@deepseek-ai/dsh-fs').FileSystem} dshFs ctx.fs.
 * @param {string} root normalized project root.
 * @param {string} childSlug slug of the task whose status was just updated.
 * @param {object} [opts] { signal?, sandboxPolicy? } forwarded to writeText.
 * @returns {Promise<{ ok: boolean, changed: boolean, parentSlug: string | null, status?: string | null, reason?: string, error?: string }>}
 */
export async function cascadeParentStatus(dshFs, root, childSlug, opts = {}) {
  const skip = (reason) => ({ ok: true, changed: false, parentSlug: null, reason })
  if (typeof childSlug !== 'string' || !childSlug) return skip('no_child')

  const childTarget = await dshFs.resolve(path.join(root, '.trellis', 'tasks', childSlug, 'task.json'))
  let childJson
  try {
    childJson = JSON.parse((await dshFs.readText(childTarget)).replace(/^\uFEFF/, ''))
  } catch {
    return skip('child_unreadable')
  }
  const parentRes = validateParentSlug(childJson && childJson.parentSlug)
  if (!parentRes.ok) return skip('invalid_parent')
  const parentSlug = parentRes.parentSlug
  if (!parentSlug || parentSlug === childSlug) return skip('no_parent')

  // Archived parents live outside the active tree; a missing active task.json
  // is therefore exactly the "archived / invisible parent" case.
  const parentTarget = await dshFs.resolve(path.join(root, '.trellis', 'tasks', parentSlug, 'task.json'))
  if (!(await dshFs.stat(parentTarget))) return skip('parent_archived_or_missing')
  let parentJson
  try {
    parentJson = JSON.parse((await dshFs.readText(parentTarget)).replace(/^\uFEFF/, ''))
  } catch {
    return skip('parent_unreadable')
  }
  if (!parentJson || typeof parentJson !== 'object') return skip('parent_unreadable')
  if (parentJson.archived === true) return skip('parent_archived')
  // An already-completed parent is history; never rewrite it from a child update.
  if (parentJson.status === 'completed') return { ok: true, changed: false, parentSlug, status: 'completed', reason: 'parent_already_completed' }

  const workType =
    (parentJson.work && typeof parentJson.work.type === 'string' && parentJson.work.type) ||
    parentSlug.split('-')[0] ||
    'feat'
  const track = TRACKS[workType] || TRACKS.feat

  // Aggregate all siblings pointing at the same parent from the active tree.
  // The just-written child is part of this scan because the update handler
  // calls us only after updateTaskRecord has persisted it.
  const statuses = []
  try {
    const tasksDirAbs = path.join(root, '.trellis', 'tasks')
    const tasksDirTarget = await dshFs.resolve(tasksDirAbs)
    const entries = await dshFs.listDir(tasksDirTarget)
    for (const entry of entries) {
      if (!entry || typeof entry.name !== 'string' || entry.name === 'archive' || entry.name.startsWith('.')) continue
      try {
        const target = await dshFs.resolve(path.join(tasksDirAbs, entry.name, 'task.json'))
        const json = JSON.parse((await dshFs.readText(target)).replace(/^\uFEFF/, ''))
        if (!json || typeof json !== 'object') continue
        const link = validateParentSlug(json.parentSlug)
        if (!link.ok || link.parentSlug !== parentSlug) continue
        if (typeof json.status === 'string' && TASK_STATUSES.includes(json.status)) statuses.push(json.status)
      } catch {
        /* unreadable sibling: ignore, never fail the whole cascade */
      }
    }
  } catch {
    return skip('siblings_unreadable')
  }
  if (statuses.length === 0) return skip('no_siblings')

  const next = { ...parentJson }
  let changed = false
  let newStatus = null
  if (statuses.some((s) => s === 'in_progress')) {
    newStatus = 'in_progress'
    if (next.status !== 'in_progress') {
      next.status = 'in_progress'
      changed = true
    }
    const currentStage = next.work && typeof next.work.stage === 'string' ? next.work.stage : ''
    if (!currentStage || stagePhase(workType, currentStage) === 'planning') {
      if (!next.work || typeof next.work !== 'object') next.work = { type: workType }
      if (next.work.stage !== track.in_progress) {
        next.work.stage = track.in_progress
        changed = true
      }
    }
  } else if (statuses.every((s) => s === 'completed')) {
    newStatus = 'completed'
    if (next.status !== 'completed') {
      next.status = 'completed'
      changed = true
      next.steps = track.stages.map((stage) => ({
        id: `auto-${stage}`,
        title: stage,
        status: 'completed',
        verification: 'none',
        verified: true,
      }))
    }
  } else {
    return skip('no_status_change')
  }

  if (!changed) return { ok: true, changed: false, parentSlug, status: newStatus, reason: 'already_current' }
  if (newStatus === 'completed') {
    const gate = checkStepsCompletion(next.steps)
    if (!gate.ok) return { ok: false, changed: false, parentSlug, error: gate.error }
  }

  await dshFs.writeText(parentTarget, JSON.stringify(next, null, 2), undefined, opts.signal, opts.sandboxPolicy)
  return { ok: true, changed: true, parentSlug, status: newStatus }
}
