Page({
  data: {
    loading: false,
    list: [],
    status: "", // 为空则查全部，可填 pending/confirmed/cancelled
    startDate: "",
    endDate: "",
    dateFilter: "",
  },
  onLoad() {
    this.fetchList();
  },
  async fetchList() {
    this.setData({ loading: true });
    try {
      const res = await wx.cloud.callFunction({
        name: "manageAdminAppoint",
        data: {
          action: "list",
          status: this.data.status,
          startDate: this.data.startDate,
          endDate: this.data.endDate,
          limit: 50,
          skip: 0,
        },
      });
      if (!res.result || !res.result.success)
        throw new Error(res.result?.message || "加载失败");

      //打印数据
      console.log("list:", res.result.data);

      const formattedList = (res.result.data || []).map((item) => {
        return Object.assign({}, item, {
          appointmentTime: this.formatTime(item.appointmentTime),
        });
      });

      this.setData({ list: formattedList });
    } catch (e) {
      wx.showToast({ title: e.message || "加载失败", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  //格式化时间
  formatTime(timeStr) {
    if (!timeStr) return "";
    const date = new Date(timeStr);
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, "0");
    const day = date.getDate().toString().padStart(2, "0");
    const hour = date.getHours().toString().padStart(2, "0");
    const minute = date.getMinutes().toString().padStart(2, "0");
    return `${year}-${month}-${day} ${hour}:${minute}`;
  },

  //日期选择
  onDateChange(e) {
    const selectedDate = e.detail.value; // 拿到 "2023-10-01"

    this.setData(
      {
        dateFilter: selectedDate, // 1. 更新界面显示
        startDate: `${selectedDate} 00:00:00`, // 2. 准备好开始时间
        endDate: `${selectedDate} 23:59:59`, // 3. 准备好结束时间
      },
      () => {
        // 4. 等数据更新完，马上重新查表
        this.fetchList();
      }
    );
  },
  //重置
  resetFilter() {
    this.setData({
      dateFilter: "",
      startDate: "",
      endDate: "",
    });
    this.fetchList();
  },

  // 确认订单
  async onConfirmed(e) {
    const id = e.currentTarget.dataset.id;

    wx.showLoading({ title: "确认中..." });
    try {
      const res = await wx.cloud.callFunction({
        name: "manageAdminAppoint",
        data: { action: "update", appointmentId: id, status: "confirmed" },
      });

      if (!res.result || !res.result.success) {
        throw new Error(res.result?.message || "确认失败");
      }

      wx.showToast({ title: "已确认" });
      this.fetchList();
    } catch (err) {
      wx.showToast({ title: err.message || "确认失败", icon: "none" });
    } finally {
      wx.hideLoading();
    }
  },
});
