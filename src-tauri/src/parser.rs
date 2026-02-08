use crate::event_mapper::EventMapper;
use chrono::{DateTime, Utc};
use evtx::EvtxParser;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Event {
    pub event_id: u64,
    pub provider: String,
    pub time_created: DateTime<Utc>,
    pub computer: String,
    pub description: String,
    pub data: HashMap<String, String>,
    pub xml: String,

    // Extra fields
    pub level: u8, // 1=Critical, 2=Error, 3=Warning, 4=Info, 0=Unknown
    pub login_type: Option<u64>,
    pub login_type_desc: Option<String>,
    pub username: Option<String>,
    pub domain: Option<String>,
    pub ip_address: Option<String>,
    pub workstation: Option<String>,
    pub failure_status: Option<String>,
    pub target_username: Option<String>,
    pub target_domain: Option<String>,
    pub subject_username: Option<String>,
    pub subject_domain: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EventDisplay {
    pub event_id: u64,
    pub provider: String,
    pub time_created: DateTime<Utc>,
    pub computer: String,
    pub description: String,
    pub level: u8,
    
    // Include data for list view preview
    pub data: HashMap<String, String>,

    // Summary fields useful for filtering/display
    pub login_type: Option<u64>,
    pub username: Option<String>,
    pub ip_address: Option<String>,
    pub failure_status: Option<String>,
    pub target_username: Option<String>,
    pub subject_username: Option<String>,
    pub index: usize, // Index in the original vector
}

impl EventDisplay {
    pub fn from_event(e: &Event, index: usize) -> Self {
        Self {
            event_id: e.event_id,
            provider: e.provider.clone(),
            time_created: e.time_created,
            computer: e.computer.clone(),
            description: e.description.clone(),
            level: e.level,
            data: e.data.clone(),
            login_type: e.login_type,
            username: e.username.clone(),
            ip_address: e.ip_address.clone(),
            failure_status: e.failure_status.clone(),
            target_username: e.target_username.clone(),
            subject_username: e.subject_username.clone(),
            index,
        }
    }
}

impl From<&Event> for EventDisplay {
    fn from(e: &Event) -> Self {
        Self::from_event(e, 0) // Fallback if index not provided, ideally should not be used
    }
}

#[derive(Deserialize, Debug)]
struct EvtxJsonRecord {
    #[serde(rename = "Event")]
    event: EventStructure,
}

#[derive(Deserialize, Debug)]
struct EventStructure {
    #[serde(rename = "System")]
    system: SystemData,
    #[serde(rename = "EventData")]
    event_data: Option<Value>,
    #[serde(rename = "UserData")]
    user_data: Option<Value>,
}

#[derive(Deserialize, Debug)]
struct SystemData {
    #[serde(rename = "EventID")]
    event_id: Value,
    #[serde(rename = "Provider")]
    provider: ProviderData,
    #[serde(rename = "TimeCreated")]
    time_created: Value,
    #[serde(rename = "Computer")]
    computer: String,
    #[serde(rename = "Level")]
    level: Option<Value>,
}

#[derive(Deserialize, Debug)]
struct ProviderData {
    #[serde(rename = "Name")]
    name: Option<String>,
}

pub fn parse_file(path: &str) -> Result<Vec<Event>, String> {
    let path = Path::new(path);
    if !path.exists() {
        return Err(format!("File not found: {}", path.display()));
    }

    let mut parser = EvtxParser::from_path(path).map_err(|e| e.to_string())?;
    let mut events = Vec::new();

    for record_result in parser.records_json() {
        match record_result {
            Ok(record) => match serde_json::from_str::<EvtxJsonRecord>(&record.data) {
                Ok(json_record) => {
                    let event = process_record(json_record, record.data);
                    events.push(event);
                }
                Err(e) => {
                    eprintln!("Failed to parse JSON record: {}", e);
                }
            },
            Err(e) => eprintln!("Error parsing record: {}", e),
        }
    }

    Ok(events)
}

fn process_record(record: EvtxJsonRecord, raw_json: String) -> Event {
    let system = record.event.system;

    // Parse EventID
    let event_id = match system.event_id {
        Value::Number(n) => n.as_u64().unwrap_or(0),
        Value::Object(map) => {
            if let Some(text) = map.get("#text") {
                text.as_u64().unwrap_or(0)
            } else {
                0
            }
        }
        _ => 0,
    };

    let provider = system
        .provider
        .name
        .unwrap_or_else(|| "Unknown".to_string());
    let time_created = parse_time_created(&system.time_created);
    let computer = system.computer;
    let description = EventMapper::get_event_description(event_id);

    // Parse Level
    let level = match system.level {
        Some(Value::Number(n)) => n.as_u64().unwrap_or(0) as u8,
        Some(Value::String(s)) => s.parse::<u8>().unwrap_or(0),
        Some(Value::Object(map)) => {
            if let Some(text) = map.get("#text") {
                text.as_u64().unwrap_or(0) as u8
            } else {
                0
            }
        }
        _ => 0,
    };

    let mut event_data_map = HashMap::new();

    // Parse EventData
    if let Some(data) = record.event.event_data {
        match data {
            Value::Object(map) => {
                for (k, v) in map {
                    if let Some(s) = v.as_str() {
                        event_data_map.insert(k, s.to_string());
                    } else if let Some(n) = v.as_i64() {
                        event_data_map.insert(k, n.to_string());
                    } else if let Some(b) = v.as_bool() {
                        event_data_map.insert(k, b.to_string());
                    } else {
                        event_data_map.insert(k, v.to_string());
                    }
                }
            }
            _ => {}
        }
    }

    // Parse UserData (Common in applications like MySQL, SQL Server, etc.)
    if let Some(data) = record.event.user_data {
        // UserData usually contains a nested object named after the event, or just flat xml converted to json
        // Example: <UserData><EventXML xmlns="..."><Param1>...</EventXML></UserData>
        match data {
            Value::Object(map) => {
                // Often there is a single root element inside UserData, we should traverse it
                // Flattening strategy: just put all leaf nodes into data map
                fn flatten_value(prefix: &str, v: &Value, map: &mut HashMap<String, String>) {
                    match v {
                        Value::Object(m) => {
                            for (k, sub_v) in m {
                                // Skip xmlns attributes often found in UserData
                                if k.starts_with("xmlns") {
                                    continue;
                                }

                                let new_key = if prefix.is_empty() {
                                    k.clone()
                                } else {
                                    format!("{}_{}", prefix, k)
                                };
                                flatten_value(&new_key, sub_v, map);
                            }
                        }
                        Value::String(s) => {
                            map.insert(prefix.to_string(), s.clone());
                        }
                        Value::Number(n) => {
                            map.insert(prefix.to_string(), n.to_string());
                        }
                        Value::Bool(b) => {
                            map.insert(prefix.to_string(), b.to_string());
                        }
                        _ => {}
                    }
                }

                for (k, v) in map {
                    flatten_value(&k, &v, &mut event_data_map);
                }
            }
            _ => {}
        }
    }

    let mut event = Event {
        event_id,
        provider,
        time_created,
        computer,
        description,
        data: event_data_map.clone(),
        xml: raw_json, // Storing JSON as xml/raw content

        level,
        login_type: None,
        login_type_desc: None,
        username: None,
        domain: None,
        ip_address: None,
        workstation: None,
        failure_status: None,
        target_username: None,
        target_domain: None,
        subject_username: None,
        subject_domain: None,
    };

    if EventMapper::is_login_event(event_id) {
        process_login_event(&mut event);
    } else if EventMapper::is_user_management_event(event_id) {
        process_user_management_event(&mut event);
    }

    event
}

fn process_login_event(event: &mut Event) {
    if let Some(val) = event.data.get("LogonType") {
        if let Ok(lt) = val.parse::<u64>() {
            event.login_type = Some(lt);
            event.login_type_desc = Some(EventMapper::get_login_type_description(lt));
        }
    }

    if let Some(val) = event.data.get("TargetUserName") {
        event.username = Some(val.clone());
    }
    if let Some(val) = event.data.get("TargetDomainName") {
        event.domain = Some(val.clone());
    }

    // Try multiple keys for IP Address
    if let Some(val) = event
        .data
        .get("IpAddress")
        .or_else(|| event.data.get("SourceNetworkAddress"))
        .or_else(|| event.data.get("ClientAddress"))
        .or_else(|| event.data.get("SourceAddress"))
    {
        // Filter out empty or "-" IPs
        if val != "-" && !val.is_empty() {
            event.ip_address = Some(val.clone());
        }
    }

    if let Some(val) = event.data.get("WorkstationName") {
        event.workstation = Some(val.clone());
    }

    if event.event_id == 4625 {
        let status = event.data.get("Status").map(|s| s.as_str()).unwrap_or("");
        let sub_status = event
            .data
            .get("SubStatus")
            .map(|s| s.as_str())
            .unwrap_or("");
        if !status.is_empty() || !sub_status.is_empty() {
            event.failure_status = Some(format!("{}:{}", status, sub_status));
        }
    }
}

fn process_user_management_event(event: &mut Event) {
    if let Some(val) = event.data.get("TargetUserName") {
        event.target_username = Some(val.clone());
    }
    if let Some(val) = event.data.get("TargetDomainName") {
        event.target_domain = Some(val.clone());
    }
    if let Some(val) = event.data.get("SubjectUserName") {
        event.subject_username = Some(val.clone());
    }
    if let Some(val) = event.data.get("SubjectDomainName") {
        event.subject_domain = Some(val.clone());
    }
}

fn parse_time_created(v: &Value) -> DateTime<Utc> {
    let time_str = if let Some(s) = v.get("SystemTime").and_then(|v| v.as_str()) {
        Some(s)
    } else if let Some(attrs) = v.get("#attributes") {
        attrs.get("SystemTime").and_then(|v| v.as_str())
    } else {
        None
    };

    if let Some(s) = time_str {
        if let Ok(dt) = DateTime::parse_from_rfc3339(s) {
            return dt.with_timezone(&Utc);
        }
    }

    Utc::now()
}
