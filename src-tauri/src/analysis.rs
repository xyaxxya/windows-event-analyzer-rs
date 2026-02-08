use crate::parser::Event;
use serde::Serialize;
use std::collections::HashMap;

#[derive(Serialize, Clone)]
pub struct FileAccessInfo {
    pub time: String,
    pub file_name: String,
    pub access_mask: String,
    pub event_id: u64,
}

#[derive(Serialize)]
pub struct SessionAnalysis {
    pub session_id: String,
    pub username: String,
    pub ip_address: String,
    pub login_time: String,
    pub accessed_files: Vec<FileAccessInfo>,
}

fn decode_access_mask(mask: &str) -> String {
    let mask_u32 = if mask.starts_with("0x") {
        u32::from_str_radix(&mask[2..], 16).unwrap_or(0)
    } else {
        mask.parse::<u32>().unwrap_or(0)
    };

    let mut accesses = Vec::new();
    if mask_u32 & 0x1 != 0 {
        accesses.push("ReadData");
    }
    if mask_u32 & 0x2 != 0 {
        accesses.push("WriteData");
    }
    if mask_u32 & 0x4 != 0 {
        accesses.push("AppendData");
    }
    if mask_u32 & 0x10000 != 0 {
        accesses.push("Delete");
    }
    if mask_u32 & 0x40 != 0 {
        accesses.push("DeleteChild");
    }
    if mask_u32 & 0x80 != 0 {
        accesses.push("ReadAttributes");
    }
    if mask_u32 & 0x100 != 0 {
        accesses.push("WriteAttributes");
    }

    if accesses.is_empty() {
        mask.to_string()
    } else {
        accesses.join(", ")
    }
}

pub fn analyze_file_access_chains(
    events: &[Event],
    include_direct_access: bool,
) -> Vec<SessionAnalysis> {
    let mut sessions: HashMap<String, SessionAnalysis> = HashMap::new();

    // Pass 1: Identify Sessions (4624)
    for event in events {
        if event.event_id == 4624 {
            if let Some(logon_id) = event.data.get("TargetLogonId") {
                let username = event
                    .username
                    .clone()
                    .or(event.target_username.clone())
                    .unwrap_or_else(|| "Unknown".to_string());
                let ip = event.ip_address.clone().unwrap_or_default();

                sessions.insert(
                    logon_id.clone(),
                    SessionAnalysis {
                        session_id: logon_id.clone(),
                        username,
                        ip_address: ip,
                        login_time: event.time_created.to_string(),
                        accessed_files: Vec::new(),
                    },
                );
            }
        }
    }

    // Pass 2: Identify File Access (4663)
    for event in events {
        if event.event_id == 4663 {
            // Check if it is a File object
            let is_file = event
                .data
                .get("ObjectType")
                .map(|t| t.contains("File"))
                .unwrap_or(false);

            if is_file {
                if let Some(subject_logon_id) = event.data.get("SubjectLogonId") {
                    let file_name = event.data.get("ObjectName").cloned().unwrap_or_default();
                    let access_mask_raw = event.data.get("AccessMask").cloned().unwrap_or_default();
                    let access_mask = decode_access_mask(&access_mask_raw);

                    let access_info = FileAccessInfo {
                        time: event.time_created.to_string(),
                        file_name,
                        access_mask,
                        event_id: event.event_id,
                    };

                    if let Some(session) = sessions.get_mut(subject_logon_id) {
                        session.accessed_files.push(access_info);
                    } else if include_direct_access {
                        // Create a pseudo-session for direct access events if login event is missing
                        // This uses SubjectUserName from the 4663 event itself
                        let username = event
                            .data
                            .get("SubjectUserName")
                            .cloned()
                            .unwrap_or_else(|| "Unknown".to_string());

                        // We check if we already created a pseudo-session for this ID
                        sessions
                            .entry(subject_logon_id.clone())
                            .or_insert_with(|| SessionAnalysis {
                                session_id: subject_logon_id.clone(),
                                username,
                                ip_address: "Unknown (No Login Event)".to_string(),
                                login_time: "Unknown (External Log?)".to_string(),
                                accessed_files: Vec::new(),
                            })
                            .accessed_files
                            .push(access_info);
                    }
                }
            }
        }
    }

    // Filter out sessions with no file access
    let mut result: Vec<SessionAnalysis> = sessions
        .into_values()
        .filter(|s| !s.accessed_files.is_empty())
        .collect();

    // Sort: Sessions with known login time first, then others. Within that, by time desc.
    result.sort_by(|a, b| {
        let a_known = a.login_time != "Unknown (External Log?)";
        let b_known = b.login_time != "Unknown (External Log?)";

        if a_known && !b_known {
            std::cmp::Ordering::Less // a first
        } else if !a_known && b_known {
            std::cmp::Ordering::Greater // b first
        } else {
            // Both known or both unknown
            // If known, compare strings (ISO format works)
            // If unknown, maybe compare first file access time?
            // For simplicity, just string compare login_time, but for unknown it's constant string.
            // Let's rely on string compare for now, "Unknown..." starts with U, timestamps start with 2.
            // So timestamps come before "Unknown" in ASCII if we want desc? No.
            // 2025... vs Unknown...
            // We want latest first.
            b.login_time.cmp(&a.login_time)
        }
    });

    // Sort files within session by time
    for session in &mut result {
        session.accessed_files.sort_by(|a, b| a.time.cmp(&b.time));
    }

    result
}
