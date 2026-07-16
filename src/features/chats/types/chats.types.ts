export interface ChatUser {
  id: string;
  username: string;
  fullName: string;
  avatarUrl: string | null;
}

export interface GroupSummary {
  id: string;
  name: string;
  description: string | null;
  isPrivate: boolean;
  inviteCode: string | null;
  membersCount: number;
  myRole: 'member' | 'admin' | 'owner' | null;
  createdBy: string;
}

export type GroupMessageKind = 'text' | 'image' | 'file' | 'announcement' | 'system';

export interface GroupMessage {
  id: string;
  groupId: string;
  sender: ChatUser;
  kind: GroupMessageKind;
  body: string | null;
  createdAt: string;
}

export interface DmConversation {
  id: string;
  otherUser: ChatUser;
  lastMessage: { body: string | null; senderId: string; createdAt: string } | null;
  lastMessageAt: string;
  unread: boolean;
}

export interface DmMessage {
  id: string;
  conversationId: string;
  senderId: string;
  body: string | null;
  createdAt: string;
}

export interface MessagesPage<T> {
  items: T[];
  nextCursor: string | null;
}

export type NotificationType = 'comment' | 'reply' | 'accepted' | 'follow' | string;

export interface AppNotification {
  id: string;
  type: NotificationType;
  actor: ChatUser | null;
  entityType: string | null;
  entityId: string | null;
  title: string;
  data: Record<string, string>;
  readAt: string | null;
  createdAt: string;
}
