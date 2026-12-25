// 看片记录（B 站追番）的出参形状（唯一出处）。

function watchItemVO(item) {
  return {
    id: item.id,
    title: item.title,
    cover: item.cover,
    typeName: item.typeName,
    status: item.status,
    totalEps: item.totalEps,
    progress: item.progress,
    progressText: item.progressText,
    isFinish: item.isFinish,
    indexShow: item.indexShow,
    score: item.score,
    synopsis: item.synopsis,
    styles: item.styles,
    badge: item.badge,
    externalUrl: item.externalUrl
  };
}

function watchListVO(result) {
  return {
    enabled: result.enabled,
    items: result.items.map(watchItemVO),
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    stats: result.stats,
    fetchedAt: result.fetchedAt
  };
}

module.exports = { watchItemVO, watchListVO };
