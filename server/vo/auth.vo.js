function loginResult(token, admin) {
  return {
    token,
    admin: {
      id: admin.admin_id,
      name: admin.admin_name,
      avatar: admin.admin_avatar,
      role: admin.admin_role,
    },
  };
}

module.exports = { loginResult };