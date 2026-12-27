// 公开搜索控制器：入参校验走 DTO，匹配/排序/片段走 services/search，出参走 VO。
// 只负责取 query、调用搜索服务并把结果转成响应。
const { searchQueryDTO } = require('@dto/search.dto');
const { searchPublishedPosts } = require('@services/search');
const { searchResultVO } = require('@vo/search.vo');

exports.searchPosts = async (req, res) => {
  const query = searchQueryDTO(req.query);
  const result = await searchPublishedPosts(query);
  res.json(searchResultVO(result));
};
