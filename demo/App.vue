<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { AgentInput } from '../src'
import type { AgentInputContent, AgentInputExpose, AgentInputItem, AgentInputSendPayload, AgentInputSuggestion, AgentInputTag, AgentInputTheme, AgentInputTrigger } from '../src'
import SuggestionMenu from './SuggestionMenu.vue'

const agents: AgentInputItem[] = [
  { label: '通用助手', value: 'general' },
  { label: '研究助手', value: 'research' },
  { label: '代码助手', value: 'coding' },
]

const skills: AgentInputTag[] = [
  { type: 'tag', label: '季度报告', value: 'report.pdf', color: 'var(--demo-report-label)' },
  { label: '参考链接', value: 'reference.url' },
  { label: '选中内容', value: 'selection' },
]

const outputLanguage = { type: 'input', label: '输出语言', value: '中文' } satisfies AgentInputTag
const articleTopic = {
  type: 'select',
  label: '文章主题',
  value: 'campus',
  options: [
    { label: 'Campus', value: 'campus' },
    { label: 'Travel', value: 'travel' },
    { label: 'Technology', value: 'technology' },
  ],
} satisfies AgentInputTag

const inlineTags: AgentInputTag[] = [
  outputLanguage,
  { type: 'input', label: '输出格式', value: 'Markdown' },
  articleTopic,
]

const connectors: AgentInputItem[] = [
  { label: 'GitHub', value: 'github' },
  { label: 'Notion', value: 'notion' },
  { label: 'Google Drive', value: 'google-drive' },
]

const mentionGroups = [
  {
    id: 'add', label: '添加', items: [
      { label: '上传文件', value: 'file' },
      { label: '上传文件夹', value: 'folder' },
    ],
  },
  { id: 'agent', label: '智能体', items: agents },
  { id: 'connector', label: '连接器', items: connectors },
]
const slashGroups = [
  { id: 'skill', label: '技能', items: skills },
  { id: 'tag', label: '标签', items: inlineTags },
]

type SuggestionLauncher = AgentInputTrigger | 'agent' | 'connector'

const composer = ref<AgentInputExpose | null>(null)
const menu = ref<InstanceType<typeof SuggestionMenu> | null>(null)
const activeLauncher = ref<SuggestionLauncher | null>(null)
const expandedLauncher = computed(() => menu.value ? activeLauncher.value : null)
const visibleMentionGroups = computed(() => {
  const launcher = activeLauncher.value
  return launcher === 'agent' || launcher === 'connector'
    ? mentionGroups.filter(group => group.id === launcher)
    : mentionGroups
})
let closeOnClick: SuggestionLauncher | null = null
const filePicker = ref<HTMLInputElement | null>(null)
const folderPicker = ref<HTMLInputElement | null>(null)
const theme = ref<AgentInputTheme>('light')
const content = ref<AgentInputContent>([])
const agent = ref<AgentInputItem | null>(agents[0])
const selectedConnectors = ref<AgentInputItem[]>([])
const loading = ref(false)
const enableAtTrigger = ref(true)
const enableSlashTrigger = ref(true)
const lastSend = shallowRef<AgentInputSendPayload | null>(null)
const lastTagClick = shallowRef<AgentInputTag | null>(null)
const lastAgentClick = shallowRef<AgentInputItem | null>(null)
const sendCount = ref(0)
const stopCount = ref(0)

onMounted(() => {
  if (folderPicker.value) folderPicker.value.webkitdirectory = true
  window.addEventListener('pointerdown', rememberLauncher, true)
})

onBeforeUnmount(() => window.removeEventListener('pointerdown', rememberLauncher, true))

function rememberLauncher(event: PointerEvent) {
  // Read the open launcher before AgentInput handles outside pointer-down.
  const target = event.target instanceof Element ? event.target.closest('button[data-suggestion-launcher]') : null
  const launcher = expandedLauncher.value
  closeOnClick = event.isPrimary && event.button === 0 && target?.getAttribute('data-suggestion-launcher') === launcher
    ? launcher
    : null
}

function toggleSuggestion(event: MouseEvent, launcher: SuggestionLauncher) {
  const shouldClose = expandedLauncher.value === launcher || (event.detail > 0 && closeOnClick === launcher)
  closeOnClick = null
  if (shouldClose) {
    menu.value?.close()
    activeLauncher.value = null
    composer.value?.focus()
    return
  }
  activeLauncher.value = launcher
  composer.value?.openSuggestion(launcher === '/' ? '/' : '@')
}

function handleDraftTrigger(event: InputEvent | CompositionEvent) {
  if (!activeLauncher.value || !(event.target instanceof HTMLElement) || !event.target.isContentEditable) return
  if (event instanceof InputEvent && (event.isComposing || event.inputType !== 'insertText')) return
  if (/[@/]/u.test(event.data ?? '')) activeLauncher.value = null
}

function handleSuggestion(item: AgentInputTag, group: string, suggestion: AgentInputSuggestion) {
  if (group === 'add') {
    const picker = item.value === 'folder' ? folderPicker.value : filePicker.value
    if (!picker) return
    // Start each dialog with an empty selection so the same files count as a change.
    picker.value = ''
    suggestion.close({ clearTrigger: true })
    picker.click()
  } else if (group === 'agent') {
    suggestion.setAgent(item)
  } else if (group === 'skill' || group === 'tag') {
    suggestion.insertTag(item)
  } else if (group === 'connector') {
    if (!selectedConnectors.value.some(connector => connector.value === item.value)) {
      selectedConnectors.value.push(item)
    }
    suggestion.close({ clearTrigger: true })
  }
}

function handleFileSelection(event: Event) {
  const input = event.currentTarget as HTMLInputElement
  for (const file of input.files ?? []) console.log(file)
}

function removeConnector(value: string) {
  selectedConnectors.value = selectedConnectors.value.filter(connector => connector.value !== value)
  composer.value?.focus()
}

function fillExample() {
  content.value = [
    '请读一下', skills[0], '，再打开', skills[1], '。',
    '\n用', outputLanguage, '写一篇关于', articleTopic, '的文章。',
    '\n字数要求', { type: 'input', label: '输入字数', value: '' }, '，输出格式',
    {
      type: 'select',
      label: '选择输出格式',
      value: '',
      options: [
        { label: 'Markdown', value: 'markdown' },
        { label: '纯文本', value: 'plain-text' },
      ],
    },
    '。',
  ]
}

async function clearDraft() {
  content.value = []
  await nextTick()
  composer.value?.focus()
}

function handleSend(payload: AgentInputSendPayload) {
  lastSend.value = payload
  sendCount.value++
  loading.value = true
  content.value = []
}

function handleStop() {
  stopCount.value++
  loading.value = false
}
</script>

<template>
  <div class="demo" :data-theme="theme">
    <main class="demo__main">
      <header class="demo__heading">
        <div>
          <h1>智能体输入框</h1>
          <p>输入 <kbd>@</kbd> 查看智能体和连接器，输入 <kbd>/</kbd> 插入技能、可编辑标签或下拉标签。</p>
        </div>
        <div class="demo__tools">
          <button
            class="demo__button" type="button" data-suggestion-launcher="@"
            :aria-expanded="expandedLauncher === '@'" :disabled="!enableAtTrigger"
            @click="toggleSuggestion($event, '@')"
          >打开 @ 候选</button>
          <button
            class="demo__button" type="button" data-suggestion-launcher="/"
            :aria-expanded="expandedLauncher === '/'" :disabled="!enableSlashTrigger"
            @click="toggleSuggestion($event, '/')"
          >打开 / 候选</button>
          <button class="demo__button" type="button" @click="theme = theme === 'light' ? 'dark' : 'light'">
            {{ theme === 'light' ? '深色主题' : '浅色主题' }}
          </button>
          <label><input v-model="enableAtTrigger" type="checkbox"> 启用 @ 候选</label>
          <label><input v-model="enableSlashTrigger" type="checkbox"> 启用 / 候选</label>
        </div>
      </header>

      <div class="demo__stage">
        <input ref="filePicker" type="file" multiple hidden @change="handleFileSelection">
        <input ref="folderPicker" type="file" multiple hidden @change="handleFileSelection">
        <AgentInput
          ref="composer"
          v-model="content"
          v-model:agent="agent"
          :theme="theme"
          :loading="loading"
          :enable-at-trigger="enableAtTrigger"
          :enable-slash-trigger="enableSlashTrigger"
          :min-rows="2"
          :max-rows="5"
          placeholder="输入消息…"
          @send="handleSend"
          @stop="handleStop"
          @tag-click="lastTagClick = $event"
          @agent-click="lastAgentClick = $event"
          @suggestion-keydown="menu?.handleKeydown($event)"
          @beforeinput.capture="handleDraftTrigger"
          @input.capture="handleDraftTrigger"
          @compositionend.capture="handleDraftTrigger"
        >
          <template #header>
            <div class="demo__tools">
              <button type="button" class="demo__button" @click="fillExample">填入示例</button>
              <button type="button" class="demo__button" @click="clearDraft">清空正文</button>
            </div>
            <ul v-if="selectedConnectors.length" class="demo__connectors" role="list" aria-label="已选连接器">
              <li v-for="connector in selectedConnectors" :key="connector.value">
                <span>{{ connector.label }}</span>
                <button type="button" :aria-label="`移除连接器 ${connector.label}`" @click="removeConnector(connector.value)">
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            </ul>
          </template>
          <template #suggestion="suggestion">
            <SuggestionMenu
              :key="suggestion.trigger"
              ref="menu"
              :groups="suggestion.trigger === '@' ? visibleMentionGroups : slashGroups"
              :query="suggestion.query"
              :close="suggestion.close"
              @select="(item, group) => handleSuggestion(item, group, suggestion)"
            />
          </template>
          <template #footer>
            <div class="demo__tools">
              <button
                class="demo__button" type="button" data-suggestion-launcher="agent"
                :aria-expanded="expandedLauncher === 'agent'" :disabled="!enableAtTrigger"
                @click="toggleSuggestion($event, 'agent')"
              >智能体</button>
              <button
                class="demo__button" type="button" data-suggestion-launcher="connector"
                :aria-expanded="expandedLauncher === 'connector'" :disabled="!enableAtTrigger"
                @click="toggleSuggestion($event, 'connector')"
              >连接器</button>
              <button type="button" class="demo__button" @click="composer?.insertTag(skills[0])">插入报告技能</button>
              <span class="demo__shortcut"><kbd>Shift</kbd> + <kbd>Enter</kbd> 换行</span>
            </div>
          </template>
        </AgentInput>
      </div>

      <section class="demo__result" aria-labelledby="result-heading">
        <header>
          <h2 id="result-heading">最近一次发送</h2>
          <span aria-live="polite">发送 {{ sendCount }} 次 · 停止 {{ stopCount }} 次</span>
        </header>
        <pre v-if="lastSend" data-testid="payload">{{ JSON.stringify(lastSend, null, 2) }}</pre>
        <p v-else>点击发送按钮或按 Enter 查看事件载荷。</p>
      </section>

      <section v-if="lastTagClick" class="demo__result demo__tag-result" aria-labelledby="tag-result-heading">
        <h2 id="tag-result-heading">最近点击的标签</h2>
        <pre data-testid="tag-item">{{ JSON.stringify(lastTagClick, null, 2) }}</pre>
      </section>

      <section v-if="lastAgentClick" class="demo__result demo__tag-result" aria-labelledby="agent-result-heading">
        <h2 id="agent-result-heading">最近点击的智能体</h2>
        <pre data-testid="agent-item">{{ JSON.stringify(lastAgentClick, null, 2) }}</pre>
      </section>
    </main>
  </div>
</template>

<style lang="less" src="./demo.less"></style>
