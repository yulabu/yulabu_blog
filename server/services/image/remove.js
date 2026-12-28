// 删图（判据①：业务数据关系守卫的 check-then-act 必须同事务）。
//
// 顺序是刻意的：**在一个事务里查图、做引用守卫并删记录行，提交后再删磁盘文件**。
// 反过来「先删文件、再删行」时 DB 那步失败就会留下「记录还在、文件已没」的断链，
// 前端拿到 404 的图片；反过来的残留（文件在、记录没了）只是磁盘垃圾，且绝不会造成断链。
// 引用守卫与删行同事务，避免守卫读到旧状态后行被并发重新引用。文件删除失败只记日志。
// 两个方向的残留各有归属（2026-10 登记）：**文件在、记录没了**（本模块先删行、再删文件时失败）只是磁盘
// 垃圾，不会被任何路径扫到；**记录没生成、文件已落盘**（转码成功但建行失败）已由
// services/image/upload.js 的补偿回删兜住。刻意不做「扫 uploads/YYYY/MM 找无记录文件」的目录级对账：
// 要处理 *.thumb.webp 与原图的配对、跨目录遍历，收益（极低频的一次 DB 抖动）低于复杂度。
const { Op } = require('sequelize');
const { sequelize } = require('@config/database');
const { Image } = require('@models');
const AppError = require('@errors/AppError');
const { ORPHAN_TYPE } = require('@utils/imageRefTypes');
const { findReferencedImageIds } = require('@services/image/refs');
const { deleteImageFiles } = require('@services/image/store');
const { errTagLine } = require('@utils/log');

// 删除给定的图片 id（任一被引用则整体拒绝）；返回删除张数。
// 单张与批量的差别只在控制器的响应形状（{id,message} vs {count,message}）
async function deleteUnreferencedImages(ids) {
  const images = await sequelize.transaction(async (transaction) => {
    const found = await Image.findAll({
      where: { image_id: { [Op.in]: ids } },
      transaction
    });
    if (found.length === 0) {
      throw new AppError(404, '图片不存在');
    }

    const referenced = await findReferencedImageIds(ORPHAN_TYPE, transaction);
    const bound = found.filter(img => referenced.includes(Number(img.image_id)));
    if (bound.length > 0) {
      throw new AppError(400, found.length === 1
        ? '该图片仍被引用，无法删除'
        : `有 ${bound.length} 张图片仍被引用，无法删除`);
    }

    await Image.destroy({
      where: { image_id: { [Op.in]: found.map(img => img.image_id) } },
      transaction
    });
    return found;
  });

  for (const image of images) {
    try {
      await deleteImageFiles(image.storage_path, image.thumb_path);
    } catch (err) {
      // deleteImageFiles 内部已忽略 ENOENT；这里兜底其它异常，避免「删了行却报 500」
      console.error(errTagLine('image-remove', `文件删除失败（记录已删）: ${image.storage_path} :: ${err.message}`));
    }
  }

  return images.length;
}

module.exports = { deleteUnreferencedImages };
