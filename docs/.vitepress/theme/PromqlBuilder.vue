<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { buildQueries, guessKind, problems, type Kind } from './promql-builder'

const kinds: [Kind, string][] = [
  ['counter', 'Counter, only goes up'],
  ['gauge', 'Gauge, goes up and down'],
  ['histogram', 'Histogram, has buckets'],
]
const samples = ['http_requests_total', 'node_memory_MemAvailable_bytes', 'http_request_duration_seconds_bucket']

const form = reactive({ metric: samples[0], kind: 'counter' as Kind, by: 'job', filter: '', window: '5m' })
const copied = ref('')
watch(
  () => form.metric,
  (metric) => (form.kind = guessKind(metric)),
)
const clean = computed(() => ({ ...form, metric: form.metric.trim(), filter: form.filter.trim() }))
const errors = computed(() => problems(clean.value))
const queries = computed(() => buildQueries(clean.value))

async function copy(query: string) {
  try {
    await navigator.clipboard.writeText(query)
    copied.value = query
  } catch {
    copied.value = ''
  }
  setTimeout(() => (copied.value = ''), 2000)
}
</script>

<template>
  <div class="pqb">
    <div class="pqb-fields">
      <label class="wide">Your metric<input v-model="form.metric" type="text" spellcheck="false" autocapitalize="off" autocomplete="off" /></label>
    </div>
    <p class="pqb-samples">
      Try: <button v-for="s in samples" :key="s" type="button" @click="form.metric = s">{{ s }}</button>
    </p>
    <fieldset>
      <legend>What kind is it?</legend>
      <label v-for="[id, text] in kinds" :key="id"><input v-model="form.kind" type="radio" name="pqb-kind" :value="id" /><span>{{ text }}</span></label>
    </fieldset>
    <div class="pqb-fields">
      <label>Group by<input v-model="form.by" type="text" spellcheck="false" autocapitalize="off" placeholder="job, instance" /></label>
      <label>Only where<input v-model="form.filter" type="text" spellcheck="false" autocapitalize="off" placeholder='job="api"' /></label>
      <label
        >Window<select v-model="form.window">
          <option v-for="w in ['1m', '5m', '15m', '1h']" :key="w">{{ w }}</option>
        </select></label
      >
    </div>
    <div class="pqb-out" aria-live="polite">
      <p v-for="e in errors" :key="e" class="pqb-error">{{ e }}</p>
      <template v-if="!errors.length">
        <div v-for="q in queries" :key="q.title" class="pqb-item">
          <p class="pqb-title">{{ q.title }}</p>
          <div class="pqb-code">
            <code>{{ q.query }}</code>
            <button type="button" :aria-label="`Copy: ${q.title}`" @click="copy(q.query)">{{ copied === q.query ? 'Copied' : 'Copy' }}</button>
          </div>
          <p>{{ q.note }}</p>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.pqb { margin: 20px 0 28px; padding: 20px; border: 1px solid var(--w-line); border-radius: 12px; background: var(--w-panel); }
.pqb fieldset { margin: 0 0 16px; padding: 0; border: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.pqb legend, .pqb-fields label { font-size: 14px; font-weight: 600; color: var(--w-text); }
.pqb legend { margin-bottom: 8px; }
.pqb fieldset label { position: relative; cursor: pointer; }
.pqb fieldset input { position: absolute; opacity: 0; inset: 0; cursor: pointer; }
.pqb fieldset span { display: block; padding: 8px 14px; border: 1px solid var(--w-line-strong); border-radius: 8px; font-size: 14px; line-height: 20px; color: var(--w-text); }
.pqb fieldset input:checked + span { border-color: var(--w-warm-text); background: var(--vp-c-brand-soft); }
.pqb fieldset input:focus-visible + span { outline: 2px solid var(--w-cool); outline-offset: 2px; }
.pqb-fields { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
.pqb-fields .wide { grid-column: 1 / -1; }
.pqb-fields input, .pqb-fields select { display: block; width: 100%; height: 42px; margin-top: 6px; padding: 0 12px; border: 1px solid var(--w-line-strong); border-radius: 8px; background: var(--w-wall); color: var(--w-text); font: 400 14px var(--w-mono); }
.pqb-fields input:focus, .pqb-fields select:focus { outline: 2px solid var(--w-cool); outline-offset: 0; }
.pqb-samples { margin: 8px 0 16px; font-size: 14px; color: var(--w-muted); }
.pqb-samples button { margin-right: 12px; padding: 4px 0; color: var(--w-text); font: 400 13px var(--w-mono); text-decoration: underline; text-underline-offset: 3px; overflow-wrap: anywhere; }
.pqb-out { margin-top: 18px; padding-top: 2px; border-top: 1px solid var(--w-line); }
.pqb-item { margin-top: 16px; }
.pqb-item p { margin: 6px 0 0; font-size: 14px; line-height: 1.5; color: var(--w-muted); }
.pqb-item .pqb-title { margin: 0 0 6px; font-weight: 600; color: var(--w-text); }
.pqb-code { display: flex; gap: 10px; align-items: flex-start; justify-content: space-between; padding: 10px 12px; border-radius: 8px; background: var(--w-wall); }
.pqb-code code { padding: 4px 0; border: 0; background: none; color: var(--w-text); font-size: 14px; line-height: 1.6; white-space: pre-wrap; overflow-wrap: anywhere; }
.pqb-code button { flex: none; padding: 5px 12px; border: 1px solid var(--w-line-strong); border-radius: 6px; font-size: 13px; color: var(--w-text); }
.pqb-error { margin: 14px 0 0; color: var(--w-warm-text); }
@media (max-width: 480px) { .pqb { padding: 14px; } }
</style>
