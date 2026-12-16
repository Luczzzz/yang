import { createApp } from 'vue'
import 'leaflet/dist/leaflet.css'
import './dashboard.css'
import App from './App.vue'
import { NOANIM } from './demo.js'

document.documentElement.classList.toggle('noanim', NOANIM)
createApp(App).mount('#app')
