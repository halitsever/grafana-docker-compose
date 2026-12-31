<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { build, defaults, type Runner, type Task } from './promtool-command'

const tasks: [Task, string][] = [
  ['config', 'Check prometheus.yml'],
  ['rules', 'Check a rule file'],
  ['test', 'Unit test alerts'],
  ['metrics', 'Lint a /metrics page'],
  ['query', 'Run a query'],
  ['tsdb', 'See what fills the disk'],
  ['ready', 'Is the server ready?'],
]
const runners: [Runner, string][] = [
  ['binary', 'promtool is installed'],
  ['docker', 'Docker, nothing installed'],
  ['container', 'Inside my Prometheus container'],
]
const labels: Record<Task, string> = {
  config: 'Config file',
  rules: 'Rule file',
  test: 'Test file',
  metrics: 'Metrics address',
  query: 'Server address',
  tsdb: 'Data folder',
  ready: 'Server address',
}

const form = reactive({ task: 'config' as Task, runner: 'docker' as Runner, target: defaults.config, query: 'up == 0', tag: 'v3.16.0', container: 'prometheus' })
const copied = ref('')
watch(
  () => form.task,
  (task) => (form.target = defaults[task]),
)
const result = computed(() => build(form))
const inContainer = computed(() => form.runner === 'container' || (form.runner === 'docker' && ['query', 'tsdb', 'ready'].includes(form.task)))
const showTarget = computed(() => !(form.task === 'tsdb' && inContainer.value))

async function copy() {
  try {
    await navigator.clipboard.writeText(result.value.command)
    copied.value = 'Copied'
  } catch {
    copied.value = 'Select the text'
  }
  setTimeout(() => (copied.value = ''), 2000)
}
</script>

<template>
  <div class="ptc">
    <fieldset>
      <legend>What do you want to do?</legend>
      <label v-for="[id, text] in tasks" :key="id"><input v-model="form.task" type="radio" name="ptc-task" :value="id" /><span>{{ text }}</span></label>
    </fieldset>
    <fieldset>
      <legend>How do you run promtool?</legend>
      <label v-for="[id, text] in runners" :key="id"><input v-model="form.runner" type="radio" name="ptc-run" :value="id" /><span>{{ text }}</span></label>
    </fieldset>
    <div class="ptc-fields">
      <label v-if="showTarget">{{ labels[form.task] }}<input v-model="form.target" type="text" spellcheck="false" autocapitalize="off" /></label>
      <label v-if="form.task === 'query'">PromQL query<input v-model="form.query" type="text" spellcheck="false" autocapitalize="off" /></label>
      <label v-if="inContainer">Container name<input v-model="form.container" type="text" spellcheck="false" autocapitalize="off" /></label>
      <label v-else-if="form.runner === 'docker'">Prometheus version<input v-model="form.tag" type="text" spellcheck="false" autocapitalize="off" /></label>
    </div>
    <div class="ptc-out" aria-live="polite">
      <code>{{ result.command }}</code>
      <button type="button" @click="copy">{{ copied || 'Copy' }}</button>
      <p v-for="note in result.notes" :key="note">{{ note }}</p>
    </div>
  </div>
</template>

<style scoped>
.ptc { margin: 20px 0 28px; padding: 20px; border: 1px solid var(--w-line); border-radius: 12px; background: var(--w-panel); }
.ptc fieldset { margin: 0 0 16px; padding: 0; border: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.ptc legend, .ptc-fields label { font-size: 14px; font-weight: 600; color: var(--w-text); }
.ptc legend { margin-bottom: 8px; }
.ptc fieldset label { position: relative; cursor: pointer; }
.ptc fieldset input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
.ptc fieldset span { display: block; padding: 8px 14px; border: 1px solid var(--w-line-strong); border-radius: 8px; font-size: 14px; line-height: 20px; color: var(--w-text); }
.ptc fieldset input:checked + span { border-color: var(--w-warm-text); background: var(--vp-c-brand-soft); }
.ptc fieldset input:focus-visible + span { outline: 2px solid var(--w-cool); outline-offset: 2px; }
.ptc-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 12px; }
.ptc-fields input { display: block; width: 100%; height: 42px; margin-top: 6px; padding: 0 12px; border: 1px solid var(--w-line-strong); border-radius: 8px; background: var(--w-wall); color: var(--w-text); font: 400 14px var(--w-mono); }
.ptc-fields input:focus { outline: 2px solid var(--w-cool); outline-offset: 0; }
.ptc-out { margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--w-line); }
.ptc-out code { display: block; padding: 12px 14px; border-radius: 8px; background: var(--w-wall); color: var(--w-text); font-size: 14px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
.ptc-out button { margin: 10px 0 0; padding: 8px 16px; border-radius: 8px; background: var(--w-warm-text); color: #14100c; font-size: 14px; font-weight: 600; }
.ptc-out p { margin: 10px 0 0; font-size: 14px; line-height: 1.5; color: var(--w-muted); }
@media (max-width: 480px) { .ptc { padding: 14px; } .ptc fieldset span { padding: 8px 11px; } }
</style>
