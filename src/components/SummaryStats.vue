<script setup>
import Metric from './Metric.vue'
import Corners from './Corners.vue'
import InfoTip from './InfoTip.vue'
</script>
<template>
  <section class="basic">
    <div class="basic-panel">
      <Corners />
      <div class="bg-group">
        <span class="bg-icon"
          ><svg class="ic"><use href="#i-users" /></svg
        ></span>
        <div>
          <div class="bg-label">全量WCN<InfoTip name="totalWcn" /></div>
          <Metric as="div" class="bg-num" path="basic.totalWcn" />
        </div>
      </div>
      <div class="vdiv"></div>
      <div class="bg-group" style="flex: 1.25">
        <span class="bg-icon"
          ><svg class="ic"><use href="#i-user-check" /></svg
        ></span>
        <div>
          <div class="bg-label">生活在本地（含就读）<InfoTip name="local" /></div>
          <Metric as="div" class="bg-num mid" path="basic.local" />
          <div class="bg-sub">
            <span>在校生<Metric as="b" path="basic.localStudent" /></span>
            <span>非在校生<Metric as="b" path="basic.localNonStudent" /></span>
          </div>
        </div>
      </div>
      <div class="vdiv"></div>
      <div class="bg-group">
        <span class="bg-icon"
          ><svg class="ic"><use href="#i-pin" /></svg
        ></span>
        <div>
          <div class="bg-label">外地</div>
          <Metric as="div" class="bg-num" path="basic.other" />
        </div>
      </div>
    </div>

    <div class="basic-panel">
      <Corners />
      <div class="bg-group" style="flex: 1.15">
        <span class="bg-icon"
          ><svg class="ic"><use href="#i-shield" /></svg
        ></span>
        <div>
          <div class="bg-label">生活在本地前科（含就读）<InfoTip name="localCrime" /></div>
          <Metric as="div" class="bg-num" path="basic.localCrime" />
        </div>
      </div>
      <div class="vdiv"></div>
      <div class="bstat">
        <span class="lb">本地户籍</span><Metric as="span" class="nm" path="basic.localHousehold" />
      </div>
      <div class="bstat">
        <span class="lb">外来流入</span><Metric as="span" class="nm" path="basic.inflow" />
      </div>
      <div class="bstat">
        <span class="lb">在校生<InfoTip name="crimeStudent" /></span
        ><Metric as="span" class="nm" path="basic.crimeStudent" />
      </div>
      <div class="bstat">
        <span class="lb">非在校生</span><Metric as="span" class="nm" path="basic.crimeNonStudent" />
      </div>
    </div>
  </section>
</template>
