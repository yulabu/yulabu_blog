module.exports = (sequelize, DataTypes) => {
  const Admin = sequelize.define('Admin', {
    admin_id: {
      type: DataTypes.BIGINT.UNSIGNED,
      primaryKey: true,
      autoIncrement: true
    },
    admin_name: {
      type: DataTypes.STRING(24),
      allowNull: false,
      unique: true,
      comment: '管理员用户名'
    },
    admin_password: {
      type: DataTypes.STRING(128),
      allowNull: false,
      comment: '加密后的密码'
    },
    admin_avatar: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: '头像URL'
    },
    admin_role: {
      type: DataTypes.ENUM('admin', 'super'),
      allowNull: false,
      defaultValue: 'admin',
      comment: '角色：super 可执行高敏操作'
    },
    token_version: {
      type: DataTypes.INTEGER.UNSIGNED,
      allowNull: false,
      defaultValue: 0,
      comment: '令牌版本号，改密时 +1 使旧令牌失效'
    }
  }, {
    tableName: 'admin',
    timestamps: true,
    underscored: true
  });
  return Admin;
};