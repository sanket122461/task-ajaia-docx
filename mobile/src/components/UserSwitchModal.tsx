import { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { User } from '../types';

interface UserSwitchModalProps {
  visible: boolean;
  users: User[];
  currentUser: User | null;
  apiBaseUrl: string;
  onSaveApiBaseUrl: (url: string) => void;
  onSelectUser: (user: User) => void;
  onLoginOrRegister: (email: string, name?: string) => Promise<void>;
  onClose: () => void;
}

export function UserSwitchModal({
  visible,
  users,
  currentUser,
  apiBaseUrl,
  onSaveApiBaseUrl,
  onSelectUser,
  onLoginOrRegister,
  onClose,
}: UserSwitchModalProps) {
  const [urlDraft, setUrlDraft] = useState(apiBaseUrl);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async () => {
    setError(null);
    if (!email.trim()) {
      setError('Enter an email address.');
      return;
    }
    try {
      await onLoginOrRegister(email.trim(), name.trim() || undefined);
      setName('');
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>Account &amp; Server</Text>
            {currentUser && (
              <TouchableOpacity onPress={onClose}>
                <Text style={styles.closeText}>Close</Text>
              </TouchableOpacity>
            )}
          </View>

          <ScrollView style={styles.body}>
            <Text style={styles.label}>SWITCH SEEDED USER</Text>
            {users.map((u) => {
              const active = u.id === currentUser?.id;
              return (
                <TouchableOpacity
                  key={u.id}
                  onPress={() => onSelectUser(u)}
                  style={[styles.userRow, active && styles.userRowActive]}
                >
                  <View>
                    <Text style={styles.userName}>{u.name}</Text>
                    <Text style={styles.userEmail}>{u.email}</Text>
                  </View>
                  {active && <Text style={styles.activeBadge}>Active</Text>}
                </TouchableOpacity>
              );
            })}

            <Text style={styles.label}>SIGN IN / CREATE USER</Text>
            {error && <Text style={styles.errorText}>{error}</Text>}
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Name (for new account)"
              style={styles.input}
            />
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="Email address"
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.input}
            />
            <TouchableOpacity style={styles.darkBtn} onPress={handleLogin}>
              <Text style={styles.darkBtnText}>Continue with Email</Text>
            </TouchableOpacity>

            <Text style={styles.label}>BACKEND API URL</Text>
            <TextInput
              value={urlDraft}
              onChangeText={setUrlDraft}
              autoCapitalize="none"
              placeholder="http://10.0.2.2:4000/api"
              style={styles.input}
            />
            <TouchableOpacity
              style={styles.outlineBtn}
              onPress={() => onSaveApiBaseUrl(urlDraft.trim())}
            >
              <Text style={styles.outlineBtnText}>Apply API URL &amp; Reload</Text>
            </TouchableOpacity>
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
    maxHeight: '88%',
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
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 12,
    marginBottom: 8,
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    marginBottom: 8,
  },
  userRowActive: { borderColor: '#2563eb', backgroundColor: '#eff6ff' },
  userName: { fontSize: 14, fontWeight: '600', color: '#0f172a' },
  userEmail: { fontSize: 12, color: '#64748b' },
  activeBadge: { fontSize: 12, fontWeight: '700', color: '#2563eb' },
  input: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 8,
    backgroundColor: '#ffffff',
  },
  darkBtn: {
    backgroundColor: '#0f172a',
    borderRadius: 10,
    paddingVertical: 11,
    alignItems: 'center',
    marginBottom: 8,
  },
  darkBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 14 },
  outlineBtn: {
    borderWidth: 1,
    borderColor: '#2563eb',
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 18,
  },
  outlineBtnText: { color: '#2563eb', fontWeight: '700', fontSize: 14 },
  errorText: { color: '#dc2626', fontSize: 12, marginBottom: 6 },
});
