use crate::parser::{Event, EventDisplay};
use chrono::{DateTime, Utc};
use serde::Serialize;
use std::collections::{HashMap, HashSet};

#[derive(Serialize)]
pub struct TimelineBucket {
    pub time: String,
    pub count: usize,
}

pub struct SearchEngine {
    events: Vec<Event>,
    event_id_index: HashMap<u64, Vec<usize>>,
    username_index: HashMap<String, Vec<usize>>,
    ip_address_index: HashMap<String, Vec<usize>>,
    computer_index: HashMap<String, Vec<usize>>,
    provider_index: HashMap<String, Vec<usize>>,
}

impl SearchEngine {
    pub fn new(events: Vec<Event>) -> Self {
        let mut engine = SearchEngine {
            events,
            event_id_index: HashMap::new(),
            username_index: HashMap::new(),
            ip_address_index: HashMap::new(),
            computer_index: HashMap::new(),
            provider_index: HashMap::new(),
        };
        engine.build_index();
        engine
    }

    fn build_index(&mut self) {
        for (i, event) in self.events.iter().enumerate() {
            // Index Event ID
            self.event_id_index
                .entry(event.event_id)
                .or_default()
                .push(i);

            // Index Username
            if let Some(username) = &event.username {
                self.username_index
                    .entry(username.to_lowercase())
                    .or_default()
                    .push(i);
            }
            if let Some(username) = &event.target_username {
                self.username_index
                    .entry(username.to_lowercase())
                    .or_default()
                    .push(i);
            }
            if let Some(username) = &event.subject_username {
                self.username_index
                    .entry(username.to_lowercase())
                    .or_default()
                    .push(i);
            }

            // Index IP
            if let Some(ip) = &event.ip_address {
                self.ip_address_index.entry(ip.clone()).or_default().push(i);
            }

            // Index Computer
            self.computer_index
                .entry(event.computer.to_lowercase())
                .or_default()
                .push(i);

            // Index Provider
            self.provider_index
                .entry(event.provider.to_lowercase())
                .or_default()
                .push(i);
        }
    }

    pub fn get_events_slice(&self) -> &[Event] {
        &self.events
    }

    pub fn get_total_count(&self) -> usize {
        self.events.len()
    }

    pub fn get_event(&self, index: usize) -> Option<Event> {
        self.events.get(index).cloned()
    }

    fn get_filtered_indices(
        &self,
        query: &str,
        start_date: Option<DateTime<Utc>>,
        end_date: Option<DateTime<Utc>>,
    ) -> Vec<usize> {
        let mut results: Vec<usize> = if query.trim().is_empty() {
            (0..self.events.len()).collect()
        } else {
            // Advanced Filtering Syntax
            let terms: Vec<&str> = query.split_whitespace().collect();
            let mut matches = HashSet::new();
            let mut first_term = true;

            for term in terms {
                let current_matches: HashSet<usize>;

                if term.contains(':') {
                    let parts: Vec<&str> = term.splitn(2, ':').collect();
                    let field = parts[0].to_lowercase();
                    let value = parts[1].to_lowercase();

                    // Handle exact match modifier "=" e.g. "id:=4624"
                    let (clean_value, exact) = if value.starts_with('=') {
                        (&value[1..], true)
                    } else {
                        (value.as_str(), false)
                    };

                    current_matches = match field.as_str() {
                        "id" | "eventid" => {
                            if let Ok(id) = clean_value.parse::<u64>() {
                                if exact {
                                    self.event_id_index
                                        .get(&id)
                                        .cloned()
                                        .unwrap_or_default()
                                        .into_iter()
                                        .collect()
                                } else {
                                    // Partial match on ID? "46" matches "4624", "4625"
                                    // Iterate index keys
                                    let mut indices = HashSet::new();
                                    for (k, v) in &self.event_id_index {
                                        if k.to_string().contains(clean_value) {
                                            indices.extend(v.iter().cloned());
                                        }
                                    }
                                    indices
                                }
                            } else {
                                HashSet::new()
                            }
                        }
                        "user" | "username" => {
                            // Iterate username index for efficiency compared to full scan
                            let mut indices = HashSet::new();
                            for (user, idxs) in &self.username_index {
                                if exact {
                                    if user == clean_value {
                                        indices.extend(idxs.iter().cloned());
                                    }
                                } else {
                                    if user.contains(clean_value) {
                                        indices.extend(idxs.iter().cloned());
                                    }
                                }
                            }
                            indices
                        }
                        "ip" => {
                            let mut indices = HashSet::new();
                            for (ip, idxs) in &self.ip_address_index {
                                if exact {
                                    if ip == clean_value {
                                        indices.extend(idxs.iter().cloned());
                                    }
                                } else {
                                    if ip.contains(clean_value) {
                                        indices.extend(idxs.iter().cloned());
                                    }
                                }
                            }
                            indices
                        }
                        "computer" => {
                            let mut indices = HashSet::new();
                            for (comp, idxs) in &self.computer_index {
                                if exact {
                                    if comp == clean_value {
                                        indices.extend(idxs.iter().cloned());
                                    }
                                } else {
                                    if comp.contains(clean_value) {
                                        indices.extend(idxs.iter().cloned());
                                    }
                                }
                            }
                            indices
                        }
                        "provider" | "source" => {
                            let mut indices = HashSet::new();
                            for (prov, idxs) in &self.provider_index {
                                if exact {
                                    if prov == clean_value {
                                        indices.extend(idxs.iter().cloned());
                                    }
                                } else {
                                    if prov.contains(clean_value) {
                                        indices.extend(idxs.iter().cloned());
                                    }
                                }
                            }
                            indices
                        }
                        "data" | "content" => {
                            // Deep search in data map - Linear scan required
                            self.events
                                .iter()
                                .enumerate()
                                .filter(|(_, e)| {
                                    e.data.values().any(|v| {
                                        let v_lower = v.to_lowercase();
                                        if exact {
                                            v_lower == clean_value
                                        } else {
                                            v_lower.contains(clean_value)
                                        }
                                    })
                                })
                                .map(|(i, _)| i)
                                .collect()
                        }
                        "description" | "desc" => self
                            .events
                            .iter()
                            .enumerate()
                            .filter(|(_, e)| {
                                let d = e.description.to_lowercase();
                                if exact {
                                    d == clean_value
                                } else {
                                    d.contains(clean_value)
                                }
                            })
                            .map(|(i, _)| i)
                            .collect(),
                        _ => HashSet::new(), // Unknown field
                    };
                } else {
                    // Global search
                    let term_lower = term.to_lowercase();
                    current_matches = self
                        .events
                        .iter()
                        .enumerate()
                        .filter(|(_, e)| {
                            e.event_id.to_string().contains(&term_lower)
                                || e.provider.to_lowercase().contains(&term_lower)
                                || e.description.to_lowercase().contains(&term_lower)
                                || e.data
                                    .values()
                                    .any(|v| v.to_lowercase().contains(&term_lower))
                        })
                        .map(|(i, _)| i)
                        .collect();
                }

                if first_term {
                    matches = current_matches;
                    first_term = false;
                } else {
                    // AND logic: intersection
                    matches = matches.intersection(&current_matches).cloned().collect();
                }
            }

            matches.into_iter().collect()
        };

        // Apply Date Filtering
        if start_date.is_some() || end_date.is_some() {
            results.retain(|&idx| {
                let event_time = self.events[idx].time_created;
                if let Some(start) = start_date {
                    if event_time < start {
                        return false;
                    }
                }
                if let Some(end) = end_date {
                    if event_time > end {
                        return false;
                    }
                }
                true
            });
        }

        results
    }

    pub fn search(
        &self,
        query: &str,
        page: usize,
        page_size: usize,
        start_date: Option<DateTime<Utc>>,
        end_date: Option<DateTime<Utc>>,
        sort_by: Option<String>,
        sort_order: Option<String>,
    ) -> (Vec<EventDisplay>, usize) {
        let mut results = self.get_filtered_indices(query, start_date, end_date);
        let total = results.len();

        // Sorting
        if let Some(field) = sort_by {
            let order = sort_order.as_deref().unwrap_or("asc");
            let is_asc = order == "asc";

            results.sort_by(|&a_idx, &b_idx| {
                let a = &self.events[a_idx];
                let b = &self.events[b_idx];

                let cmp = match field.as_str() {
                    "id" => a.event_id.cmp(&b.event_id),
                    "time" => a.time_created.cmp(&b.time_created),
                    "provider" => a.provider.cmp(&b.provider),
                    "computer" => a.computer.cmp(&b.computer),
                    "user" => {
                        let ua = a.username.as_deref().unwrap_or("");
                        let ub = b.username.as_deref().unwrap_or("");
                        ua.cmp(ub)
                    }
                    "ip" => {
                        let ia = a.ip_address.as_deref().unwrap_or("");
                        let ib = b.ip_address.as_deref().unwrap_or("");
                        ia.cmp(ib)
                    }
                    _ => std::cmp::Ordering::Equal,
                };

                if is_asc {
                    cmp
                } else {
                    cmp.reverse()
                }
            });
        } else {
            // Default sort by index (original order)
            results.sort_unstable();
        }

        // Pagination
        let start = page * page_size;
        let end = (start + page_size).min(total);

        let page_data = if start < total {
            results[start..end]
                .iter()
                .map(|&idx| {
                    let e = &self.events[idx];
                    EventDisplay {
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
                        index: idx,
                    }
                })
                .collect()
        } else {
            Vec::new()
        };

        (page_data, total)
    }

    pub fn export(
        &self,
        query: &str,
        start_date: Option<DateTime<Utc>>,
        end_date: Option<DateTime<Utc>>,
        sort_by: Option<String>,
        sort_order: Option<String>,
        path: &str,
        format: &str,
    ) -> Result<usize, String> {
        let mut matching_indices = self.get_filtered_indices(query, start_date, end_date);

        // Apply sorting
        if let Some(field) = sort_by {
            let order = sort_order.as_deref().unwrap_or("asc");
            matching_indices.sort_by(|&a, &b| {
                let event_a = &self.events[a];
                let event_b = &self.events[b];

                let cmp = match field.as_str() {
                    "time" => event_a.time_created.cmp(&event_b.time_created),
                    "id" => event_a.event_id.cmp(&event_b.event_id),
                    "provider" => event_a.provider.cmp(&event_b.provider),
                    "computer" => event_a.computer.cmp(&event_b.computer),
                    _ => std::cmp::Ordering::Equal,
                };

                if order == "desc" {
                    cmp.reverse()
                } else {
                    cmp
                }
            });
        } else {
            matching_indices.sort_unstable();
        }

        let count = matching_indices.len();

        if format == "csv" {
            let mut wtr = csv::Writer::from_path(path).map_err(|e| e.to_string())?;
            wtr.write_record(&[
                "Event ID",
                "Time",
                "Provider",
                "Level",
                "Computer",
                "User",
                "Description",
                "Data",
            ])
            .map_err(|e| e.to_string())?;

            for i in matching_indices {
                let event = &self.events[i];
                wtr.write_record(&[
                    event.event_id.to_string(),
                    event.time_created.to_string(),
                    event.provider.clone(),
                    event.failure_status.clone().unwrap_or_default(),
                    event.computer.clone(),
                    event
                        .username
                        .clone()
                        .or(event.target_username.clone())
                        .unwrap_or_default(),
                    event.description.replace("\n", " "),
                    serde_json::to_string(&event.data).unwrap_or_default(),
                ])
                .map_err(|e| e.to_string())?;
            }
            wtr.flush().map_err(|e| e.to_string())?;
        } else if format == "json" {
            let events: Vec<&Event> = matching_indices.iter().map(|&i| &self.events[i]).collect();
            let file = std::fs::File::create(path).map_err(|e| e.to_string())?;
            serde_json::to_writer_pretty(file, &events).map_err(|e| e.to_string())?;
        } else {
            return Err("Unsupported format".to_string());
        }

        Ok(count)
    }

    pub fn get_timeline_data(
        &self,
        query: &str,
        start_date: Option<DateTime<Utc>>,
        end_date: Option<DateTime<Utc>>,
    ) -> Vec<TimelineBucket> {
        let indices = self.get_filtered_indices(query, start_date, end_date);
        if indices.is_empty() {
            return Vec::new();
        }

        let first_time = self.events[indices[0]].time_created;
        let (min, max) = indices
            .iter()
            .fold((first_time, first_time), |(min, max), &i| {
                let t = self.events[i].time_created;
                (if t < min { t } else { min }, if t > max { t } else { max })
            });

        if min > max {
            return Vec::new();
        }

        let duration = max.signed_duration_since(min);
        let use_hour = duration.num_hours() < 72; // Use hours if less than 3 days

        let mut buckets: HashMap<String, usize> = HashMap::new();

        for &i in &indices {
            let t = self.events[i].time_created;
            let key = if use_hour {
                t.format("%Y-%m-%d %H:00").to_string()
            } else {
                t.format("%Y-%m-%d").to_string()
            };
            *buckets.entry(key).or_default() += 1;
        }

        let mut result: Vec<TimelineBucket> = buckets
            .into_iter()
            .map(|(time, count)| TimelineBucket { time, count })
            .collect();

        result.sort_by(|a, b| a.time.cmp(&b.time));
        result
    }
}
