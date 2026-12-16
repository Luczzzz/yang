/* 右侧趋势图演示数据：本年/上年同期曲线，用于计算同比、环比 */
export const months = ['1月', '2月', '3月', '4月', '5月', '6月']

export const analytics = {
  all: {
    growth: {
      title: '风险关注人员增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [1020, 1090, 1140, 1195, 1248, 1290],
      previous: [890, 945, 992, 1040, 1085, 1128],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [31, 40, 46, 53, 61, 66],
      handled: [25, 33, 39, 45, 53, 59],
      previous: [25, 31, 37, 43, 50, 57],
    },
  },
  sex: {
    growth: {
      title: '性侵受害人增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [88, 121, 149, 178, 214, 235],
      previous: [72, 96, 121, 145, 170, 198],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [12, 15, 17, 19, 22, 23],
      handled: [10, 13, 15, 17, 20, 21],
      previous: [10, 12, 14, 16, 18, 20],
    },
  },
  sui: {
    growth: {
      title: '关注人员增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [78, 89, 98, 107, 115, 123],
      previous: [70, 81, 90, 98, 107, 116],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [2, 3, 4, 4, 5, 6],
      handled: [2, 3, 4, 4, 5, 6],
      previous: [1, 2, 2, 3, 4, 5],
    },
  },
  crime: {
    growth: {
      title: '前科人员增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [230, 265, 288, 310, 334, 356],
      previous: [205, 232, 255, 275, 297, 318],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [11, 14, 16, 19, 21, 22],
      handled: [8, 10, 12, 14, 16, 18],
      previous: [9, 11, 13, 15, 17, 19],
    },
  },
  other: {
    growth: {
      title: '本地入所增长趋势',
      currentName: '本年',
      previousName: '上年',
      current: [28, 32, 35, 39, 43, 46],
      previous: [25, 28, 31, 34, 37, 41],
    },
    warn: {
      title: '预警情况统计',
      warnName: '本年预警',
      handledName: '已处置',
      previousName: '上年同期',
      warn: [6, 8, 9, 11, 13, 15],
      handled: [5, 7, 8, 10, 12, 14],
      previous: [5, 6, 8, 9, 11, 13],
    },
  },
}
