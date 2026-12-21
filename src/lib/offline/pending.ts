import type {
	Attendance,
	EvenementPresence,
	Grade,
	PresenceStatus,
	RepetitionPresence
} from '#lib/api/types';
import {
	belongsToCurrentUser,
	isValidationError,
	type QueueItem
} from './queue';

export type PendingBadge = 'En attente de synchronisation' | 'À corriger (422)';

export function pendingBadge(item: QueueItem): PendingBadge {
	return isValidationError(item) ? 'À corriger (422)' : 'En attente de synchronisation';
}

export function pendingItemsForUser(queue: QueueItem[], userId: number | null): QueueItem[] {
	return queue.filter((item) => belongsToCurrentUser(item, userId));
}

function latestMatch(
	queue: QueueItem[],
	userId: number | null,
	predicate: (item: QueueItem) => boolean
): QueueItem | undefined {
	return pendingItemsForUser(queue, userId)
		.filter(predicate)
		.sort((a, b) => a.created_at.localeCompare(b.created_at))
		.at(-1);
}

export function mergePendingAttendances(
	server: Attendance[],
	queue: QueueItem[],
	userId: number | null,
	sessionId: number
): { items: Attendance[]; pending: QueueItem | undefined } {
	const pending = latestMatch(
		queue,
		userId,
		(item) =>
			item.type === 'attendance' &&
			(item.payload as { session_id?: number }).session_id === sessionId
	);
	if (!pending) return { items: server, pending };
	const payloadItems = ((pending.payload as { items?: Attendance[] }).items ?? []) as Attendance[];
	const byId = new Map(server.map((row) => [row.enrollment_id, row]));
	for (const row of payloadItems) byId.set(row.enrollment_id, row);
	return { items: [...byId.values()], pending };
}

export function mergePendingGrades(
	server: Grade[],
	queue: QueueItem[],
	userId: number | null,
	evaluationId: number,
	classId: number
): { items: Grade[]; pending: QueueItem | undefined } {
	const pending = latestMatch(
		queue,
		userId,
		(item) => {
			const payload = item.payload as { evaluation_id?: number; class_id?: number };
			return (
				item.type === 'grade' &&
				payload.evaluation_id === evaluationId &&
				payload.class_id === classId
			);
		}
	);
	if (!pending) return { items: server, pending };
	const payloadItems = ((pending.payload as { items?: Grade[] }).items ?? []) as Grade[];
	const byId = new Map(server.map((row) => [row.enrollment_id, row]));
	for (const row of payloadItems) byId.set(row.enrollment_id, row);
	return { items: [...byId.values()], pending };
}

export function mergePendingEvenementPresences(
	server: EvenementPresence[],
	queue: QueueItem[],
	userId: number | null,
	evenementId: number,
	classId: number
): { items: EvenementPresence[]; pending: QueueItem | undefined } {
	const pending = latestMatch(
		queue,
		userId,
		(item) => {
			const payload = item.payload as { evenement_id?: number; class_id?: number };
			return (
				item.type === 'evenement_presence' &&
				payload.evenement_id === evenementId &&
				payload.class_id === classId
			);
		}
	);
	if (!pending) return { items: server, pending };
	const payloadItems = ((pending.payload as { items?: EvenementPresence[] }).items ??
		[]) as EvenementPresence[];
	const byId = new Map(server.map((row) => [row.enrollment_id, row]));
	for (const row of payloadItems) byId.set(row.enrollment_id, row);
	return { items: [...byId.values()], pending };
}

export function mergePendingRepetitionPresences(
	server: RepetitionPresence[],
	queue: QueueItem[],
	userId: number | null,
	repetitionId: number
): { items: RepetitionPresence[]; pending: QueueItem | undefined } {
	const pending = latestMatch(
		queue,
		userId,
		(item) =>
			item.type === 'repetition_presence' &&
			(item.payload as { repetition_id?: number }).repetition_id === repetitionId
	);
	if (!pending) return { items: server, pending };
	const payloadItems = ((pending.payload as { items?: RepetitionPresence[] }).items ??
		[]) as RepetitionPresence[];
	const byId = new Map(server.map((row) => [row.enrollment_id, row]));
	for (const row of payloadItems) byId.set(row.enrollment_id, row);
	return { items: [...byId.values()], pending };
}

export function applyAttendanceMaps(
	enrollments: { id: number }[],
	rows: Attendance[]
): { map: Record<number, PresenceStatus>; motifs: Record<number, string> } {
	const map: Record<number, PresenceStatus> = {};
	const motifs: Record<number, string> = {};
	for (const enrollment of enrollments) {
		const row = rows.find((item) => item.enrollment_id === enrollment.id);
		map[enrollment.id] = row?.statut || 'present';
		motifs[enrollment.id] = row?.motif ?? '';
	}
	return { map, motifs };
}
