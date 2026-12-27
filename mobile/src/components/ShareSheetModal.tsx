import { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { DocumentDetail, SharePermission, User } from '../types';

interface ShareSheetModalProps {
  visible: boolean;
  doc: DocumentDetail;
  users: User[];
  currentUser: User;
  onClose: () => void;
  onShare: (targetUserId: string, permission: SharePermission) => Promise<void>;
  onRevoke: (targetUserId: string) => Promise<void>;
}

export function ShareSheetModal({
  visible,
  doc,
  users,
  currentUser,
  onClose,
  onShare,
  onRevoke,
}: ShareSheetModalProps) {
  const isOwner = doc.accessRole === 'owner';
  const candidates = users.filter((u) => u.id !== doc.ownerId);
  const [selectedUserId, setSelectedUserId] = useState(candidates[0]?.id ?? '');
  const [permission, setPermission] = useState<SharePermission>('edit');
  const [busy, setBusy] = useState(false);

  const handleGrant = async () => {
    if (!selectedUserId) return;
    setBusy(true);
    try {
      await onShare(selectedUserId, permission);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Share Document</Text>
            <TouchableOpacity onPress={onClose}>
              <Text style={styles.closeText}>Done</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.body}>
            <View style={styles.ownerBox}>
              <Text style={styles.sectionLabel}>OWNER</Text>
              <Text style={styles.personName}>
                {doc.ownerName} {doc.ownerId === currentUser.id ? '(You)' : ''}
              </Text>
              <Text style={styles.personEmail}>{doc.ownerEmail}</Text>
            </View>

            {isOwner && candidates.length > 0 && (
              <View style={styles.grantBox}>
                <Text style={styles.sectionLabel}>GRANT ACCESS</Text>
                <View style={styles.chipRow}>
                  {candidates.map((u) => (
                    <TouchableOpacity
                      key={u.id}
                      onPress={() => setSelectedUserId(u.id)}
                      style={[
                        styles.chip,
                        selectedUserId === u.id && styles.chipSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          selectedUserId === u.id && styles.chipTextSelected,
                        ]}
                      >
                        {u.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={styles.permRow}>
                  <TouchableOpacity
                    onPress={() => setPermission('edit')}
                    style={[styles.permBtn, permission === 'edit' && styles.permBtnActive]}
                  >
                    <Text
                      style={[
                        styles.permText,
                        permission === 'edit' && styles.permTextActive,
                      ]}
                    >
                      Can Edit
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setPermission('view')}
                    style={[styles.permBtn, permission === 'view' && styles.permBtnActive]}
                  >
                    <Text
                      style={[
                        styles.permText,
                        permission === 'view' && styles.permTextActive,
                      ]}
                    >
                      View Only
                    </Text>
                  </TouchableOpacity>
                </View>

                <TouchableOpacity
                  disabled={busy}
                  onPress={handleGrant}
                  style={styles.primaryBtn}
                >
                  <Text style={styles.primaryBtnText}>
                    {busy ? 'Updating...' : 'Grant Access'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}

            <Text style={styles.sectionLabel}>SHARED WITH ({doc.shares.length})</Text>
            {doc.shares.length === 0 ? (
              <Text style={styles.emptyText}>Not shared with anyone yet.</Text>
            ) : (
              doc.shares.map((share) => (
                <View key={share.id} style={styles.shareRow}>
                  <View>
                    <Text style={styles.personName}>{share.userName}</Text>
                    <Text style={styles.personEmail}>
                      {share.permission === 'edit' ? 'Can Edit' : 'View Only'}
                    </Text>
                  </View>
                  {isOwner && (
                    <TouchableOpacity
                      onPress={() => onRevoke(share.userId)}
                      style={styles.revokeBtn}
                    >
                      <Text style={styles.revokeText}>Revoke</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  card: {
    backgroundColor: '#ffffff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  title: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  closeText: { fontSize: 15, fontWeight: '600', color: '#2563eb' },
  body: { padding: 16 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginBottom: 6,
    marginTop: 8,
  },
  ownerBox: {
    backgroundColor: '#f8fafc',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 12,
  },
  grantBox: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
  },
  chipSelected: { backgroundColor: '#eff6ff', borderColor: '#2563eb' },
  chipText: { fontSize: 13, color: '#334155' },
  chipTextSelected: { color: '#1d4ed8', fontWeight: '600' },
  permRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  permBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#cbd5e1',
    alignItems: 'center',
  },
  permBtnActive: { backgroundColor: '#0f172a', borderColor: '#0f172a' },
  permText: { fontSize: 13, fontWeight: '600', color: '#334155' },
  permTextActive: { color: '#ffffff' },
  primaryBtn: {
    backgroundColor: '#2563eb',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  shareRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#f1f5f9',
  },
  personName: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  personEmail: { fontSize: 12, color: '#64748b' },
  revokeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#fef2f2',
  },
  revokeText: { color: '#dc2626', fontSize: 12, fontWeight: '600' },
  emptyText: { color: '#94a3b8', fontSize: 13, paddingVertical: 8 },
});
