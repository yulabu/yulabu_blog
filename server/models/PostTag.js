// 文章-标签关联表（多对多）：一篇文章可以挂多个标签
module.exports = (sequelize, DataTypes) => {
  const PostTag = sequelize.define('PostTag', {
    post_tag_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true
    },
    post_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      comment: '文章ID'
    },
    tag_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      allowNull: false,
      comment: '标签ID'
    }
  }, {
    tableName: 'post_tag',
    timestamps: true,
    underscored: true,
    indexes: [
      // 联合唯一索引由 belongsToMany 关联生成（Post.tags / Tag.taggedPosts）
      { fields: ['tag_id'] }
    ]
  });
  return PostTag;
};
