<template>
  <i v-for="pos in ['tl', 'tr', 'bl', 'br']" :key="pos" class="crn" :class="pos" aria-hidden="true" />
</template>
