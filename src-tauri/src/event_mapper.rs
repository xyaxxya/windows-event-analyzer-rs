pub struct EventMapper;

impl EventMapper {
    pub fn get_event_description(event_id: u64) -> String {
        match event_id {
            // 系统启动与关闭
            1074 => "系统关闭/重启 (由应用程序发起)",
            6005 => "事件日志服务已启动 (系统启动)",
            6006 => "事件日志服务已停止 (系统关闭)",
            6008 => "上一次系统关闭是意外的",
            6009 => "系统启动信息 (OS版本/补丁)",
            6013 => "系统运行时间",
            41 => "系统在未先正常关闭的情况下重新启动 (Kernel-Power)",

            // 登录/注销
            4624 => "登录成功",
            4625 => "登录失败",
            4634 => "注销成功",
            4647 => "用户启动的注销",
            4648 => "使用显式凭据尝试登录 (RunAs)",
            4672 => "使用超级用户（如管理员）进行登录",
            4776 => "域控制器尝试验证账户凭据 (NTLM)",

            // 用户账户管理
            4720 => "创建用户账户",
            4722 => "启用用户账户",
            4723 => "尝试更改账户密码",
            4724 => "尝试重置账户密码",
            4725 => "禁用用户账户",
            4726 => "删除用户账户",
            4738 => "用户账户已更改",
            4740 => "用户账户已被锁定",
            4767 => "用户账户已解锁",
            4781 => "用户账户名已更改",
            4798 => "枚举用户的本地组成员身份",

            // 组管理
            4727 => "创建安全全局组",
            4728 => "将成员添加到安全全局组",
            4729 => "从安全全局组中移除成员",
            4730 => "删除安全全局组",
            4731 => "创建安全本地组",
            4732 => "将成员添加到安全本地组",
            4733 => "从安全本地组中移除成员",
            4734 => "删除安全本地组",
            4735 => "安全本地组已更改",
            4737 => "安全全局组已更改",
            4754 => "创建安全通用组",
            4755 => "安全通用组已更改",
            4756 => "将成员添加到安全通用组",
            4757 => "从安全通用组中移除成员",
            4758 => "删除安全通用组",

            // 进程跟踪
            4688 => "已创建新进程",
            4689 => "进程已退出",

            // 计划任务
            4698 => "已创建计划任务",
            4699 => "已删除计划任务",
            4700 => "已启用计划任务",
            4701 => "已禁用计划任务",
            4702 => "已更新计划任务",

            // 服务控制
            7034 => "服务意外终止",
            7036 => "服务启动或停止状态更改",
            7040 => "服务启动类型已更改",
            7045 => "系统已安装新服务",

            // 对象访问与文件共享
            4656 => "已请求对象的句柄 (文件/注册表访问请求)",
            4658 => "已关闭对象的句柄",
            4660 => "已删除对象",
            4663 => "尝试访问对象 (文件/注册表操作)",
            5140 => "访问网络共享对象",
            5145 => "检查网络共享对象以查看是否可以授予客户端所需的访问权限",

            // 策略更改
            4703 => "令牌权限已调整",
            4719 => "系统审核策略已更改",
            4739 => "域策略已更改",

            // PowerShell 与 Defender
            4103 => "PowerShell 模块日志记录",
            4104 => "PowerShell 脚本块日志记录",
            5025 => "Windows 防火墙服务已停止",
            5031 => "Windows 防火墙阻止了应用程序接受网络连接",

            // RDP (远程桌面)
            4778 => "重新连接到 Window Station 会话 (RDP重连)",
            4779 => "断开 Window Station 会话连接 (RDP断开)",
            1149 => "用户身份验证成功 (RDP)",
            21 => "远程桌面服务: 会话登录成功",
            22 => "远程桌面服务: Shell 启动成功",
            23 => "远程桌面服务: 会话注销成功",
            24 => "远程桌面服务: 会话已断开",
            25 => "远程桌面服务: 会话重新连接成功",

            // Windows Defender / 防病毒
            1001 => "Windows Defender 扫描开始/完成/取消/错误",
            1006 => "Windows Defender 检测到恶意软件",
            1007 => "Windows Defender 已对检测到的恶意软件采取行动",
            1116 => "Windows Defender 检测到恶意软件或不需要的软件",
            1117 => "Windows Defender 采取了行动来保护系统免受恶意软件影响",
            1118 => "Windows Defender 对检测到的威胁采取了非关键性行动",
            1119 => "Windows Defender 遇到严重错误",
            2000 => "Windows Defender 定义更新成功",
            2002 => "Windows Defender 定义更新失败",
            5000 => "Windows Defender 实时保护已启用",
            5001 => "Windows Defender 实时保护已禁用",

            // WMI (Windows Management Instrumentation)
            5857 => "WMI 提供程序启动",
            5858 => "WMI 查询错误",
            5859 => "WMI 活动",
            5860 => "WMI 临时事件注册",
            5861 => "WMI 永久事件注册",

            // Print Spooler (打印服务 - PrintNightmare 相关)
            316 => "打印机驱动程序添加/更新",
            808 => "打印后台处理程序未能加载插件模块",

            // DNS Client Events
            3006 => "DNS 客户端服务无法连接到 DNS 服务器",
            3008 => "DNS 查询超时",

            // Kerberos / 认证相关
            4768 => "Kerberos 身份验证票证 (TGT) 请求",
            4769 => "Kerberos 服务票证 (TGS) 请求",
            4770 => "Kerberos 服务票证续订",
            4771 => "Kerberos 预身份验证失败",
            4772 => "Kerberos 身份验证票证请求失败",
            4774 => "映射了用于登录的账户",

            // 其他常见安全事件
            1102 => "审核日志已清除",
            4611 => "受信任的登录进程已向本地安全机构注册",
            4616 => "系统时间已更改",
            4697 => "系统中安装了服务 (安全日志)",
            4661 => "已请求对象的句柄 (SAM/AD 对象)",
            4662 => "对对象执行了操作 (AD)",
            4670 => "权限已更改",
            4673 => "调用特权服务",
            4674 => "尝试对特权对象执行操作",
            4717 => "系统安全访问权限授予了账户",
            4718 => "系统安全访问权限已从账户中删除",
            // 4739 => "域策略已更改", // Duplicate, already exists above
            4904 => "尝试注册安全事件源",
            4905 => "安全事件源注册失败",
            4946 => "Windows 防火墙例外列表已更改",
            4947 => "Windows 防火墙例外列表已更改 (规则添加)",
            4948 => "Windows 防火墙例外列表已更改 (规则删除)",
            4950 => "Windows 防火墙设置已更改",

            _ => "未知事件",
        }
        .to_string()
    }

    pub fn get_login_type_description(login_type: u64) -> String {
        match login_type {
            2 => "交互式登录（Interactive）- 用户在本地进行登录",
            3 => "网络（Network）- 连接到共享文件夹或共享打印机",
            4 => "批处理（Batch）- 通常表明某计划任务启动",
            5 => "服务（Service）- 服务启动",
            7 => "解锁（Unlock）- 屏保解锁",
            8 => "网络明文（NetworkCleartext）- 登录的密码在网络上是通过明文传输的，如FTP",
            9 => "新凭证（NewCredentials）- 使用带/Netonly参数的RUNAS命令运行一个程序",
            10 => "远程交互（RemoteInteractive）- 通过终端服务、远程桌面或远程协助访问计算机",
            11 => "缓存交互（CachedInteractive）- 以一个域用户登录而又没有域控制器可用",
            _ => "未知登录类型",
        }
        .to_string()
    }

    pub fn is_login_event(event_id: u64) -> bool {
        matches!(
            event_id,
            4624 | 4625 | 4648 | 4776 | 4768 | 4769 | 4771 | 1149 | 21 | 25
        )
    }

    pub fn is_user_management_event(event_id: u64) -> bool {
        matches!(
            event_id,
            4720 | 4722
                | 4723
                | 4724
                | 4725
                | 4726
                | 4727
                | 4728
                | 4729
                | 4730
                | 4731
                | 4732
                | 4733
                | 4734
                | 4735
                | 4737
                | 4738
                | 4740
                | 4754
                | 4755
                | 4756
                | 4757
                | 4758
                | 4767
                | 4781
                | 4798
                | 4717
                | 4718
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_get_event_description() {
        assert_eq!(EventMapper::get_event_description(4624), "登录成功");
        assert_eq!(EventMapper::get_event_description(4625), "登录失败");
        assert_eq!(
            EventMapper::get_event_description(1074),
            "系统关闭/重启 (由应用程序发起)"
        );
        assert_eq!(
            EventMapper::get_event_description(4768),
            "Kerberos 身份验证票证 (TGT) 请求"
        );
        assert_eq!(
            EventMapper::get_event_description(1116),
            "Windows Defender 检测到恶意软件或不需要的软件"
        );
        assert_eq!(EventMapper::get_event_description(999999), "未知事件");
    }

    #[test]
    fn test_is_login_event() {
        assert!(EventMapper::is_login_event(4624));
        assert!(EventMapper::is_login_event(4625));
        assert!(EventMapper::is_login_event(4648));
        assert!(EventMapper::is_login_event(4776));
        assert!(EventMapper::is_login_event(4768)); // Kerberos TGT
        assert!(EventMapper::is_login_event(1149)); // RDP auth
        assert!(!EventMapper::is_login_event(4634)); // Logoff is not login
    }

    #[test]
    fn test_is_user_management_event() {
        assert!(EventMapper::is_user_management_event(4720)); // Create user
        assert!(EventMapper::is_user_management_event(4728)); // Add to global group
        assert!(EventMapper::is_user_management_event(4756)); // Add to universal group
        assert!(EventMapper::is_user_management_event(4798)); // Enumerate user groups
        assert!(EventMapper::is_user_management_event(4717)); // System access granted
        assert!(!EventMapper::is_user_management_event(4624)); // Login is not user mgmt
    }
}
