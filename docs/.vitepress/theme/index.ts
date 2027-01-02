import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'
import '@fontsource-variable/schibsted-grotesk'
import '@fontsource-variable/spline-sans-mono'
import './custom.css'
import Landing from './Landing.vue'
import PromqlBuilder from './PromqlBuilder.vue'
import PromtoolCommand from './PromtoolCommand.vue'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('Landing', Landing)
    app.component('PromqlBuilder', PromqlBuilder)
    app.component('PromtoolCommand', PromtoolCommand)
  },
} satisfies Theme
