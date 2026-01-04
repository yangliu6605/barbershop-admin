// 云函数入口文件
const cloud = require("wx-server-sdk");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();

// 管理员 OpenID 白名单（实际使用时应该从数据库配置表读取）
const ADMIN_OPENIDS = ["oUEpIvvn5L26fHdMbBOx1ORTL3b0"];

// 云函数入口函数
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext();
  const openid = wxContext.OPENID;
  const { action, appointmentId, status, limit = 50, skip = 0 } = event;

  if (!ADMIN_OPENIDS.includes(openid)) {
    return { success: false, message: "无权限访问" };
  }

  try {
    switch (action) {
      case "list":
        // 获取所有预约列表
        return await listAppointments(event);

      case "mineList":
        // 获取当前用户的预约列表
        return await listMyAppointments({ openid, limit, skip });

      case "mineCancel":
        // 取消当前用户自己的预约
        return await cancelMyAppointment({ openid, appointmentId });

      case "update":
        // 更新预约状态
        return await updateAppointmentStatus(appointmentId, status);

      default:
        return { success: false, message: "未知操作" };
    }
  } catch (err) {
    console.error("云函数 [manageAppointments] 调用失败：", err);
    return {
      success: false,
      message: "服务器错误，请稍后再试",
    };
  }
};

// 获取预约列表
async function listAppointments(params) {
  const { status, startDate, endDate, limit = 50, skip = 0 } = params;

  let query = db.collection("appointments");

  // 按状态筛选
  if (status) {
    query = query.where({ status });
  }

  // 按时间范围筛选
  if (startDate || endDate) {
    const timeFilter = {};
    if (startDate) timeFilter.gte = new Date(startDate);
    if (endDate) timeFilter.lte = new Date(endDate);
    query = query.where({
      appointmentTime: db.command.and(
        startDate
          ? db.command.gte(new Date(startDate))
          : db.command.exists(true),
        endDate ? db.command.lte(new Date(endDate)) : db.command.exists(true)
      ),
    });
  }

  const res = await query
    .orderBy("appointmentTime", "asc")
    .skip(skip)
    .limit(limit)
    .get();

  return {
    success: true,
    data: res.data,
    total: res.data.length,
  };
}

// 更新预约状态
async function updateAppointmentStatus(appointmentId, newStatus) {
  if (!appointmentId || !newStatus) {
    return { success: false, message: "参数不完整" };
  }

  if (!["pending", "confirmed", "cancelled"].includes(newStatus)) {
    return { success: false, message: "状态值无效" };
  }

  await db
    .collection("appointments")
    .doc(appointmentId)
    .update({
      data: {
        status: newStatus,
        updateTime: db.serverDate(),
      },
    });

  return {
    success: true,
    message: "状态更新成功",
  };
}

// 获取当前用户预约列表
async function listMyAppointments({ openid, limit = 50, skip = 0 }) {
  const res = await db
    .collection("appointments")
    .where({ openid })
    .orderBy("appointmentTime", "desc")
    .skip(skip)
    .limit(limit)
    .get();

  return {
    success: true,
    data: res.data,
    total: res.data.length,
  };
}

// 取消当前用户自己的预约
async function cancelMyAppointment({ openid, appointmentId }) {
  if (!appointmentId) {
    return { success: false, message: "参数不完整" };
  }

  const doc = await db.collection("appointments").doc(appointmentId).get();
  if (!doc.data) {
    return { success: false, message: "预约不存在" };
  }
  if (doc.data.openid !== openid) {
    return { success: false, message: "无权限操作" };
  }

  await db
    .collection("appointments")
    .doc(appointmentId)
    .update({
      data: {
        status: "cancelled",
        updateTime: db.serverDate(),
      },
    });

  return {
    success: true,
    message: "已取消预约",
  };
}
