<template>
  <svg style="position: absolute; width: 0; height: 0; overflow: hidden" aria-hidden="true">
    <defs>
      <linearGradient id="gLine" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0" stop-color="#1890FF" stop-opacity="0" />
        <stop offset="1" stop-color="#2E8FE0" />
      </linearGradient>
    </defs>
    <symbol id="i-sprout" viewBox="0 0 24 24">
      <path d="M12 2.7l8 4.6v9.4l-8 4.6-8-4.6V7.3l8-4.6z" />
      <path d="M12 17.6v-5" />
      <path d="M12 12.6C12 9.4 9.7 7.2 6.7 7.2c0 3.2 2.3 5.4 5.3 5.4z" />
      <path d="M12 12.6c0-3.2 2.3-5.4 5.3-5.4 0 3.2-2.3 5.4-5.3 5.4z" />
    </symbol>
    <symbol id="i-clock" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.4V12l3.1 2" />
    </symbol>
    <symbol id="i-users" viewBox="0 0 24 24">
      <circle cx="9" cy="8.2" r="3.1" />
      <path d="M3.6 19.4c.6-3.4 2.8-5.3 5.4-5.3s4.8 1.9 5.4 5.3" />
      <path d="M15.4 5.5a3.1 3.1 0 0 1 0 5.4" />
      <path d="M17.2 14.4c1.9.7 3 2.3 3.4 4.7" />
    </symbol>
    <symbol id="i-user" viewBox="0 0 24 24">
      <circle cx="12" cy="8" r="3.3" />
      <path d="M5.6 19.6c.7-3.6 3.2-5.6 6.4-5.6s5.7 2 6.4 5.6" />
    </symbol>
    <symbol id="i-user-check" viewBox="0 0 24 24">
      <circle cx="10" cy="8" r="3.2" />
      <path d="M4.2 19.4c.6-3.4 2.8-5.3 5.8-5.3 1.5 0 2.8.5 3.9 1.3" />
      <path d="M14.2 16.6l2.1 2.1 3.6-4.2" />
    </symbol>
    <symbol id="i-user-x" viewBox="0 0 24 24">
      <circle cx="10" cy="8" r="3.2" />
      <path d="M4.2 19.4c.6-3.4 2.8-5.3 5.8-5.3 1.4 0 2.7.4 3.7 1.2" />
      <path d="M15.2 14.6l5 5" />
      <path d="M20.2 14.6l-5 5" />
    </symbol>
    <symbol id="i-pin" viewBox="0 0 24 24">
      <path
        d="M12 21c-4.2-3.8-6.4-7.2-6.4-10.1A6.4 6.4 0 0 1 12 4.3a6.4 6.4 0 0 1 6.4 6.6C18.4 13.8 16.2 17.2 12 21z"
      />
      <circle cx="12" cy="10.7" r="2.2" />
    </symbol>
    <symbol id="i-shield" viewBox="0 0 24 24">
      <path d="M12 3l7.2 2.7v5.5c0 4.6-3 8-7.2 9.8-4.2-1.8-7.2-5.2-7.2-9.8V5.7L12 3z" />
    </symbol>
    <symbol id="i-shield-alert" viewBox="0 0 24 24">
      <path d="M12 3l7.2 2.7v5.5c0 4.6-3 8-7.2 9.8-4.2-1.8-7.2-5.2-7.2-9.8V5.7L12 3z" />
      <path d="M12 8.2v4.1" />
      <path d="M12 15.4v.2" />
    </symbol>
    <symbol id="i-shield-heart" viewBox="0 0 24 24">
      <path d="M12 3l7.2 2.7v5.5c0 4.6-3 8-7.2 9.8-4.2-1.8-7.2-5.2-7.2-9.8V5.7L12 3z" />
      <path
        d="M12 15.2c-1.9-1.3-3.1-2.5-3.1-3.9 0-1 .8-1.9 1.8-1.9.5 0 1 .3 1.3.7.3-.4.8-.7 1.3-.7 1 0 1.8.9 1.8 1.9 0 1.4-1.2 2.6-3.1 3.9z"
      />
    </symbol>
    <symbol id="i-shield-check" viewBox="0 0 24 24">
      <path d="M12 3l7.2 2.7v5.5c0 4.6-3 8-7.2 9.8-4.2-1.8-7.2-5.2-7.2-9.8V5.7L12 3z" />
      <path d="M8.8 11.8l2.2 2.2 4.2-4.4" />
    </symbol>
    <symbol id="i-heart" viewBox="0 0 24 24">
      <path
        d="M12 19.8C7.2 16.4 4.4 13.3 4.4 9.9 4.4 7.4 6.3 5.5 8.7 5.5c1.3 0 2.6.6 3.3 1.7.7-1.1 2-1.7 3.3-1.7 2.4 0 4.3 1.9 4.3 4.4 0 3.4-2.8 6.5-7.6 9.9z"
      />
    </symbol>
    <symbol id="i-heart-pulse" viewBox="0 0 24 24">
      <path
        d="M12 19.8C7.2 16.4 4.4 13.3 4.4 9.9 4.4 7.4 6.3 5.5 8.7 5.5c1.3 0 2.6.6 3.3 1.7.7-1.1 2-1.7 3.3-1.7 2.4 0 4.3 1.9 4.3 4.4 0 3.4-2.8 6.5-7.6 9.9z"
      />
      <path d="M7.6 11h2l1-1.8 1.7 3.4 1-1.6h2.4" />
    </symbol>
    <symbol id="i-care" viewBox="0 0 24 24">
      <path
        d="M12 10.6c-1.7-1.1-2.8-2.2-2.8-3.5 0-1 .8-1.8 1.7-1.8.4 0 .8.2 1.1.5.3-.3.7-.5 1.1-.5.9 0 1.7.8 1.7 1.8 0 1.3-1.1 2.4-2.8 3.5z"
      />
      <path d="M4.4 13.2c2.3 3.4 4.8 5.1 7.6 5.1s5.3-1.7 7.6-5.1" />
      <path d="M7.6 15.6L6 17.4" />
      <path d="M16.4 15.6l1.6 1.8" />
    </symbol>
    <symbol id="i-mega" viewBox="0 0 24 24">
      <path d="M19.5 5.5L8 9H5.6A1.9 1.9 0 0 0 3.7 10.9v2.2A1.9 1.9 0 0 0 5.6 15H8l11.5 3.5v-13z" />
      <path d="M8.6 15.4l1 3.9" />
      <path d="M21.8 10.2a3.6 3.6 0 0 1 0 3.6" />
    </symbol>
    <symbol id="i-bell" viewBox="0 0 24 24">
      <path
        d="M12 4.2a5.4 5.4 0 0 1 5.4 5.4c0 2.9.7 4.4 1.6 5.6.4.5.1 1.3-.6 1.3H5.6c-.7 0-1-.8-.6-1.3.9-1.2 1.6-2.7 1.6-5.6A5.4 5.4 0 0 1 12 4.2z"
      />
      <path d="M10.1 19.6a2 2 0 0 0 3.8 0" />
    </symbol>
    <symbol id="i-alert" viewBox="0 0 24 24">
      <path d="M12 4.2L3.3 18.9a1 1 0 0 0 .9 1.6h15.6a1 1 0 0 0 .9-1.6L12 4.2z" />
      <path d="M12 10v4.2" />
      <path d="M12 17.1v.2" />
    </symbol>
    <symbol id="i-clip" viewBox="0 0 24 24">
      <path d="M9.2 2.9h5.6v2.4H9.2z" />
      <path
        d="M9.2 4.1H6.6a1.4 1.4 0 0 0-1.4 1.4v13.7a1.4 1.4 0 0 0 1.4 1.4h10.8a1.4 1.4 0 0 0 1.4-1.4V5.5a1.4 1.4 0 0 0-1.4-1.4h-2.6"
      />
      <path d="M9.2 13l2 2 3.8-4" />
    </symbol>
    <symbol id="i-file" viewBox="0 0 24 24">
      <path d="M6.4 3.4h7.3l4.9 4.9v12.3H6.4z" />
      <path d="M13.5 3.6v4.9h4.9" />
      <path d="M9.4 12.4h5.2M9.4 15.6h5.2" />
    </symbol>
    <symbol id="i-chat" viewBox="0 0 24 24">
      <path
        d="M4 6.6A2.6 2.6 0 0 1 6.6 4h10.8A2.6 2.6 0 0 1 20 6.6v6.8a2.6 2.6 0 0 1-2.6 2.6H12l-4.6 3.6V16H6.6A2.6 2.6 0 0 1 4 13.4V6.6z"
      />
    </symbol>
    <symbol id="i-building" viewBox="0 0 24 24">
      <rect x="5.2" y="3.8" width="13.6" height="16.6" rx="1" />
      <path d="M9 7.6h2M13 7.6h2M9 11.4h2M13 11.4h2M9 15.2h2M13 15.2h2" />
      <path d="M3.4 20.4h17.2" />
    </symbol>
    <symbol id="i-bed" viewBox="0 0 24 24">
      <path d="M3.4 5.6v12.8" />
      <path d="M3.4 14.4h17.2v4" />
      <path d="M20.6 18.4v-4.2a2.8 2.8 0 0 0-2.8-2.8h-7" />
      <circle cx="7.3" cy="10.3" r="1.7" />
    </symbol>
    <symbol id="i-moon" viewBox="0 0 24 24">
      <path d="M19.9 14.4A8 8 0 0 1 9.6 4.1a8 8 0 1 0 10.3 10.3z" />
    </symbol>
    <symbol id="i-walk" viewBox="0 0 24 24">
      <ellipse cx="8.3" cy="15.8" rx="1.9" ry="3" transform="rotate(-18 8.3 15.8)" />
      <ellipse cx="15.7" cy="15.8" rx="1.9" ry="3" transform="rotate(18 15.7 15.8)" />
    </symbol>
    <symbol id="i-grad" viewBox="0 0 24 24">
      <path d="M2.8 9.4L12 5l9.2 4.4L12 13.8 2.8 9.4z" />
      <path d="M6.6 11.6v3.9c0 1.5 2.4 2.7 5.4 2.7s5.4-1.2 5.4-2.7v-3.9" />
      <path d="M21.2 9.6v4.6" />
    </symbol>
    <symbol id="i-school" viewBox="0 0 24 24">
      <path d="M3.2 20.6h17.6" />
      <path d="M5.2 20.6v-6.4M9.8 20.6v-6.4M14.2 20.6v-6.4M18.8 20.6v-6.4" />
      <path d="M4 13.4L12 8.8l8 4.6z" />
    </symbol>
    <symbol id="i-pulse" viewBox="0 0 24 24"><path d="M3 12.6h3.6l2-4.6 3.3 8.4 2.3-6 1.4 2.2H21" /></symbol>
    <symbol id="i-hospital" viewBox="0 0 24 24">
      <rect x="4.6" y="5.4" width="14.8" height="15" rx="1.4" />
      <path d="M12 9.6v6.4M8.8 12.8h6.4" />
    </symbol>
    <symbol id="i-sun" viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="3.4" />
      <path
        d="M12 3.4v2.2M12 18.4v2.2M3.4 12h2.2M18.4 12h2.2M5.9 5.9l1.6 1.6M16.5 16.5l1.6 1.6M18.1 5.9l-1.6 1.6M7.5 16.5l-1.6 1.6"
      />
    </symbol>
    <symbol id="i-chart" viewBox="0 0 24 24">
      <path d="M4 4.4v15.2h16" />
      <path d="M7.4 14.6l3.4-4 3 2.4 4.6-5.8" />
    </symbol>
    <symbol id="i-dots" viewBox="0 0 24 24">
      <circle cx="6" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="18" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </symbol>
    <symbol id="i-flag" viewBox="0 0 24 24">
      <path d="M6.2 3.6v16.8" />
      <path d="M6.2 4.6h10.6l-2.4 3.4 2.4 3.4H6.2" />
    </symbol>
  </svg>
</template>
