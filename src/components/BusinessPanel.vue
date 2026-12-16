<script setup>
import Metric from './Metric.vue'
import Corners from './Corners.vue'
import { computed, defineAsyncComponent } from 'vue'
import MiniStat from './MiniStat.vue'
import WarningCard from './WarningCard.vue'
import PanelHeading from './PanelHeading.vue'
const LineChart = defineAsyncComponent(() => import('./LineChart.vue'))
const dim = defineModel({ type: String, required: true })
const pane = computed(() => (dim.value === 'all' ? 'overview' : dim.value))
</script>
<template>
  <section class="side-area">
    <div class="side-body">
      <section class="business-column side-pane overview-pane" :class="{ on: pane === 'overview' }">
        <Corners />
        <div class="overview-head">
          <div>
            <span class="overview-title">风险专题总览</span>
            <span class="overview-caption">重点关注人员分布</span>
          </div>
          <svg class="ic"><use href="#i-chart" /></svg>
        </div>
        <div class="overview-list">
          <div class="overview-row sex">
            <span class="overview-dot"></span>
            <span class="overview-name">防性侵</span>
            <span class="overview-note">重点关注</span>
            <Metric as="span" class="overview-value" path="preventionSexual.total" />
          </div>
          <div class="overview-row sui">
            <span class="overview-dot"></span>
            <span class="overview-name">防自杀</span>
            <span class="overview-note">重点关注</span>
            <Metric as="span" class="overview-value" path="suicide.total" />
          </div>
          <div class="overview-row crime">
            <span class="overview-dot"></span>
            <span class="overview-name">防犯罪</span>
            <span class="overview-note">重点关注</span>
            <Metric as="span" class="overview-value" path="crime.total" />
          </div>
          <div class="overview-footer">选择顶部专题，查看对应指标与预警动态</div>
        </div>
      </section>
      <!-- 防性侵 -->
      <section class="business-column side-pane" :class="{ on: pane === 'sex' }" data-d="sex">
        <Corners />

        <div class="panel" style="flex: 1.3 1 0">
          <PanelHeading icon="i-user" number="1" title="基础情况" />
          <div class="p-bd">
            <div class="core">
              <svg class="ic"><use href="#i-user" /></svg><span class="lb">防性侵关注人员</span>
              <Metric as="span" class="val" path="preventionSexual.total" />
            </div>
            <div class="minis c4">
              <MiniStat icon="i-user" label="性侵受害人" path="preventionSexual.victim" />
              <MiniStat icon="i-user" label="性侵行为人" path="preventionSexual.offender" />
              <MiniStat class="gold" icon="i-heart" label="高风险恋爱" path="preventionSexual.highRiskLove" />
              <MiniStat icon="i-dots" label="其他" path="preventionSexual.other" />
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 0.95 1 0">
          <PanelHeading icon="i-mega" number="2" title="识侵防侵宣教" />
          <div class="p-bd">
            <div class="edutotal">
              <svg class="ic"><use href="#i-mega" /></svg><span class="lb">本年度总人次</span>
              <Metric as="span" class="val" path="preventionSexual.eduTotal" />
            </div>
            <div class="minis c2">
              <MiniStat icon="i-user" label="对女学生宣教人次" path="preventionSexual.eduFemale" />
              <MiniStat icon="i-user" label="对男学生宣教人次" path="preventionSexual.eduMale" />
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 0.8 1 0">
          <PanelHeading icon="i-bell" number="3" title="预警情况" />
          <div class="p-bd">
            <div class="minis c3" style="flex: none">
              <WarningCard icon="i-bed" label="旅馆混住登记" path="preventionSexual.warn.0" />
              <WarningCard icon="i-building" label="频繁出入娱乐场所" path="preventionSexual.warn.1" />
              <WarningCard icon="i-moon" label="深夜前科同行" path="preventionSexual.warn.2" />
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 0.9 1 0">
          <PanelHeading icon="i-shield-check" number="4" title="管控重点人员" />
          <div class="p-bd">
            <div class="hcard">
              <svg class="ic"><use href="#i-chat" /></svg
              ><span class="lb">约谈高风险异常交往行为（人次）</span
              ><Metric as="span" class="nm" path="preventionSexual.keyTalk" />
            </div>
            <div class="hcard">
              <svg class="ic"><use href="#i-file" /></svg
              ><span class="lb">涉未性侵风险预警线索处置（条数）</span
              ><Metric as="span" class="nm" path="preventionSexual.keyClue" />
            </div>
          </div>
        </div>
      </section>

      <!-- 防犯罪 -->
      <section class="business-column side-pane" :class="{ on: pane === 'crime' }" data-d="crime">
        <Corners />

        <div class="panel" style="flex: 1.35 1 0">
          <PanelHeading icon="i-user" number="1" title="基础情况" />
          <div class="p-bd">
            <div class="core">
              <svg class="ic"><use href="#i-user" /></svg><span class="lb">防犯罪关注人员</span>
              <Metric as="span" class="val" path="crime.total" />
            </div>
            <div class="row3">
              <div class="subbox">
                <div class="subbox-h">
                  <svg class="ic"><use href="#i-shield" /></svg><span class="lb">前科人员</span
                  ><Metric as="span" class="nm" path="crime.previous" />
                </div>
                <div class="kvs">
                  <div class="kv"><span>盗窃</span><Metric as="b" class="g" path="crime.theft" /></div>
                  <div class="kv"><span>打架</span><Metric as="b" path="crime.fight" /></div>
                  <div class="kv"><span>吸毒</span><Metric as="b" path="crime.drugs" /></div>
                  <div class="kv"><span>卖淫嫖娼</span><Metric as="b" path="crime.prostitution" /></div>
                </div>
              </div>
              <div class="solo">
                <span class="m-top"
                  ><svg class="ic"><use href="#i-user" /></svg>闲散人员</span
                ><Metric as="span" class="m-num" path="crime.idle" />
              </div>
              <div class="solo">
                <span class="m-top"
                  ><svg class="ic"><use href="#i-user-x" /></svg>失学辍学</span
                ><Metric as="span" class="m-num" path="crime.dropout" />
              </div>
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 0.95 1 0">
          <PanelHeading icon="i-care" number="2" title="警示教育帮扶" />
          <div class="p-bd">
            <div class="minis c4" style="flex: none">
              <MiniStat icon="i-care" label="观护帮教人次" path="crime.help.care" />
              <MiniStat icon="i-grad" label="控辍保学劝返人数" path="crime.help.back" />
              <MiniStat icon="i-chat" label="回访帮扶人数" path="crime.help.revisit" />
              <MiniStat icon="i-school" label="送专门学校人数" path="crime.help.school" />
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 1 1 0">
          <PanelHeading icon="i-bell" number="3" title="预警管控情况" />
          <div class="p-bd">
            <div class="minis c3" style="flex: none">
              <WarningCard icon="i-users" label="异常聚集" path="crime.warn.0" />
              <WarningCard icon="i-building" label="频繁出入娱乐场所" path="crime.warn.1" />
              <WarningCard icon="i-moon" label="深夜前科同行" path="crime.warn.2" />
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 0.9 1 0">
          <PanelHeading icon="i-shield-check" number="4" title="常态管控措施" />
          <div class="p-bd">
            <div class="hcard" style="flex: none">
              <svg class="ic"><use href="#i-walk" /></svg><span class="lb">日常走访数</span>
              <Metric as="span" class="nm" path="crime.visits" />
              <LineChart v-if="pane === 'crime'" spark class="spark-wrap" id="sparkChart" />
            </div>
          </div>
        </div>
      </section>

      <!-- 防自杀 -->
      <section class="business-column side-pane" :class="{ on: pane === 'sui' }" data-d="sui">
        <Corners />

        <div class="panel" style="flex: 1 1 0">
          <PanelHeading icon="i-user" number="1" title="基础情况" />
          <div class="p-bd">
            <div class="core">
              <svg class="ic"><use href="#i-user" /></svg><span class="lb">防自杀关注人员</span>
              <Metric as="span" class="val" path="suicide.total" />
            </div>
            <div class="minis c4">
              <MiniStat icon="i-flag" label="教育局报送高风险" path="suicide.education" />
              <MiniStat icon="i-pulse" label="卫健数据分析" path="suicide.health" />
              <MiniStat icon="i-alert" label="涉W自杀警情发现" path="suicide.police" />
              <MiniStat icon="i-dots" label="其他渠道排摸" path="suicide.other" />
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 0.95 1 0">
          <PanelHeading icon="i-care" number="2" title="疏导帮扶情况" />
          <div class="p-bd">
            <div class="minis c3" style="flex: none">
              <MiniStat icon="i-sun" label="阳光心育活动次数" path="suicide.activities" />
              <MiniStat class="hl" icon="i-users" label="阳光心育活动人次" path="suicide.participants" />
              <MiniStat icon="i-care" label="高风险学生帮扶人次" path="suicide.support" />
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 0.85 1 0">
          <PanelHeading icon="i-bell" number="3" title="预警管控情况" />
          <div class="p-bd">
            <div class="minis c2" style="flex: none">
              <WarningCard icon="i-hospital" label="异常就诊预警" path="suicide.warnVisit" />
              <div class="wcard">
                <span class="m-top"
                  ><svg class="ic"><use href="#i-clip" /></svg>排摸联动处置次数</span
                >
                <Metric as="span" class="wnum" path="suicide.jointDisp" />
              </div>
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 0.9 1 0">
          <PanelHeading icon="i-shield-check" number="4" title="常态管控措施" />
          <div class="p-bd">
            <div class="hcard" style="flex: none">
              <svg class="ic"><use href="#i-walk" /></svg><span class="lb">日常走访数</span>
              <Metric as="span" class="nm" path="suicide.visits" />
            </div>
          </div>
        </div>
      </section>

      <!-- 其他（入所监测 · 流入/出圈/本区预警） -->
      <section class="business-column side-pane" :class="{ on: pane === 'other' }" data-d="other">
        <Corners />

        <div class="panel" style="flex: 1 1 0">
          <PanelHeading icon="i-clip" number="1" title="入所监测" />
          <div class="p-bd">
            <div class="minis c2" style="flex: none">
              <MiniStat icon="i-pin" label="本地入所" path="other.localIn" />
              <MiniStat icon="i-building" label="底库入所" path="other.baseIn" />
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 1 1 0">
          <PanelHeading icon="i-bell" number="2" title="预警管控情况" />
          <div class="p-bd">
            <div class="minis c3" style="flex: none">
              <WarningCard icon="i-pin" label="流入预警" path="other.warn.0" />
              <WarningCard icon="i-flag" label="出圈预警" path="other.warn.1" />
              <WarningCard icon="i-users" label="本区预警" path="other.warn.2" />
            </div>
          </div>
        </div>

        <div class="panel" style="flex: 1.6 1 0">
          <PanelHeading icon="i-chart" number="" title="近半年三类风险关注人员趋势" />
          <LineChart v-if="pane === 'other'" id="trendChart" />
        </div>
      </section>
    </div>
  </section>
</template>
