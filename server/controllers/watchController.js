const { listWatchDTO } = require('@dto/watch.dto');
const { watchListVO } = require('@vo/watch.vo');
const { listWatches } = require('@services/watch');

exports.getWatches = async (req, res) => {
  const params = listWatchDTO(req.query);
  const result = await listWatches(params);
  res.json(watchListVO(result));
};
