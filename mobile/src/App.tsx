import AsyncStorage from '@react-native-async-storage/async-storage';
import * as DocumentPicker from 'expo-document-picker';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { DEFAULT_API_BASE, mobileApi } from './api/client';
import { RichEditorWebView } from './components/RichEditorWebView';
import { ShareSheetModal } from './components/ShareSheetModal';
import { UserSwitchModal } from './components/UserSwitchModal';
import type {
  DocumentDetail,
  DocumentSummary,
  SharePermission,
  User,
} from './types';

const STORAGE_USER_KEY = 'docflow_mobile_user_id';
const STORAGE_API_KEY = 'docflow_mobile_api_url';

export default function App() {
  const [apiBaseUrl, setApiBaseUrl] = useState(DEFAULT_API_BASE);
  const [users, setUsers] = useState<User[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [documents, setDocuments] = useState<DocumentSummary[]>([]);
  const [activeDoc, setActiveDoc] = useState<DocumentDetail | null>(null);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftHtml, setDraftHtml] = useState('<p></p>');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [showUserModal, setShowUserModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  const loadDocuments = useCallback(
    async (baseUrl: string, userId: string, q?: string) => {
      const res = await mobileApi.listDocuments(baseUrl, userId, q);
      setDocuments(res.documents);
    },
    []
  );

  const bootstrap = useCallback(
    async (baseUrl: string) => {
      setLoading(true);
      try {
        const [{ users: fetchedUsers }, savedUserId] = await Promise.all([
          mobileApi.listUsers(baseUrl),
          AsyncStorage.getItem(STORAGE_USER_KEY),
        ]);
        setUsers(fetchedUsers);
        const picked =
          fetchedUsers.find((u) => u.id === savedUserId) ?? fetchedUsers[0] ?? null;
        setCurrentUser(picked);
        if (picked) {
          await loadDocuments(baseUrl, picked.id);
        }
      } catch (err) {
        Alert.alert(
          'Connection Error',
          err instanceof Error
            ? `${err.message}\n\nVerify backend is running at ${baseUrl}.`
            : 'Unable to reach DocFlow API.'
        );
      } finally {
        setLoading(false);
      }
    },
    [loadDocuments]
  );

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_API_KEY).then((storedUrl) => {
      const effectiveUrl = storedUrl || DEFAULT_API_BASE;
      setApiBaseUrl(effectiveUrl);
      bootstrap(effectiveUrl);
    });
  }, [bootstrap]);

  const openDocument = async (docId: string) => {
    if (!currentUser) return;
    try {
      const res = await mobileApi.getDocument(apiBaseUrl, currentUser.id, docId);
      setActiveDoc(res.document);
      setDraftTitle(res.document.title);
      setDraftHtml(res.document.contentHtml);
      setDirty(false);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to open document.');
    }
  };

  const handleCreateDoc = async () => {
    if (!currentUser) return;
    try {
      const res = await mobileApi.createDocument(apiBaseUrl, currentUser.id, 'Untitled Document');
      setActiveDoc(res.document);
      setDraftTitle(res.document.title);
      setDraftHtml(res.document.contentHtml);
      setDirty(false);
      await loadDocuments(apiBaseUrl, currentUser.id, search);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to create document.');
    }
  };

  const handleSaveDoc = async () => {
    if (!currentUser || !activeDoc || activeDoc.accessRole === 'view') return;
    setSaving(true);
    try {
      const res = await mobileApi.updateDocument(apiBaseUrl, currentUser.id, activeDoc.id, {
        title: draftTitle.trim() || 'Untitled Document',
        contentHtml: draftHtml,
      });
      setActiveDoc(res.document);
      setDraftTitle(res.document.title);
      setDirty(false);
      await loadDocuments(apiBaseUrl, currentUser.id, search);
    } catch (err) {
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Could not save changes.');
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async () => {
    if (!currentUser) return;
    const picked = await DocumentPicker.getDocumentAsync({
      type: [
        'text/plain',
        'text/markdown',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      ],
      copyToCacheDirectory: true,
    });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];

    try {
      const res = await mobileApi.importFile(apiBaseUrl, currentUser.id, {
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
      });
      setActiveDoc(res.document);
      setDraftTitle(res.document.title);
      setDraftHtml(res.document.contentHtml);
      setDirty(false);
      await loadDocuments(apiBaseUrl, currentUser.id, search);
    } catch (err) {
      Alert.alert('Import Error', err instanceof Error ? err.message : 'Import failed.');
    }
  };

  const handleAttachFile = async () => {
    if (!currentUser || !activeDoc || activeDoc.accessRole === 'view') return;
    const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (picked.canceled || !picked.assets[0]) return;
    const asset = picked.assets[0];

    try {
      const res = await mobileApi.uploadAttachment(apiBaseUrl, currentUser.id, activeDoc.id, {
        uri: asset.uri,
        name: asset.name,
        mimeType: asset.mimeType,
      });
      setActiveDoc((prev) =>
        prev ? { ...prev, attachments: [res.attachment, ...prev.attachments] } : prev
      );
    } catch (err) {
      Alert.alert('Upload Failed', err instanceof Error ? err.message : 'Could not attach file.');
    }
  };

  const handleDeleteDoc = async () => {
    if (!currentUser || !activeDoc || activeDoc.accessRole !== 'owner') return;
    Alert.alert('Delete Document', `Delete "${activeDoc.title}" permanently?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await mobileApi.deleteDocument(apiBaseUrl, currentUser.id, activeDoc.id);
          setActiveDoc(null);
          await loadDocuments(apiBaseUrl, currentUser.id, search);
        },
      },
    ]);
  };

  const ownedDocs = documents.filter((d) => d.accessRole === 'owner');
  const sharedDocs = documents.filter((d) => d.accessRole !== 'owner');

  if (loading) {
    return (
      <SafeAreaView style={styles.center}>
        <ActivityIndicator size="large" color="#2563eb" />
        <Text style={styles.loadingText}>Connecting to DocFlow...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="dark" />

      {/* Top Header */}
      <View style={styles.topBar}>
        {activeDoc ? (
          <TouchableOpacity
            onPress={() => {
              setActiveDoc(null);
              if (currentUser) loadDocuments(apiBaseUrl, currentUser.id, search);
            }}
            style={styles.backBtn}
          >
            <Text style={styles.backBtnText}>← Docs</Text>
          </TouchableOpacity>
        ) : (
          <Text style={styles.brand}>DocFlow Mobile</Text>
        )}

        <TouchableOpacity
          onPress={() => setShowUserModal(true)}
          style={styles.userPill}
        >
          <Text style={styles.userPillText}>
            {currentUser ? currentUser.name : 'Sign In'}
          </Text>
        </TouchableOpacity>
      </View>

      {activeDoc && currentUser ? (
        <View style={styles.editorContainer}>
          <View style={styles.titleRow}>
            <TextInput
              value={draftTitle}
              editable={activeDoc.accessRole !== 'view'}
              onChangeText={(text) => {
                setDraftTitle(text);
                setDirty(true);
              }}
              placeholder="Document Title"
              style={styles.titleInput}
            />
            <Text style={styles.roleBadge}>
              {activeDoc.accessRole === 'owner'
                ? 'Owner'
                : activeDoc.accessRole === 'edit'
                ? 'Can Edit'
                : 'View Only'}
            </Text>
          </View>

          <View style={styles.actionRow}>
            {activeDoc.accessRole !== 'view' && (
              <TouchableOpacity
                disabled={saving}
                onPress={handleSaveDoc}
                style={[styles.actionBtn, dirty && styles.actionBtnPrimary]}
              >
                <Text
                  style={[
                    styles.actionBtnText,
                    dirty && styles.actionBtnTextPrimary,
                  ]}
                >
                  {saving ? 'Saving...' : dirty ? 'Save Changes' : 'Saved'}
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() => setShowShareModal(true)}
              style={styles.actionBtn}
            >
              <Text style={styles.actionBtnText}>
                Share ({activeDoc.shares.length})
              </Text>
            </TouchableOpacity>

            {activeDoc.accessRole !== 'view' && (
              <TouchableOpacity onPress={handleAttachFile} style={styles.actionBtn}>
                <Text style={styles.actionBtnText}>
                  + Attach ({activeDoc.attachments.length})
                </Text>
              </TouchableOpacity>
            )}

            {activeDoc.accessRole === 'owner' && (
              <TouchableOpacity onPress={handleDeleteDoc} style={styles.deleteBtn}>
                <Text style={styles.deleteBtnText}>Delete</Text>
              </TouchableOpacity>
            )}
          </View>

          <RichEditorWebView
            documentId={activeDoc.id}
            initialHtml={activeDoc.contentHtml}
            readOnly={activeDoc.accessRole === 'view'}
            ownerName={activeDoc.ownerName}
            onChangeHtml={(html) => {
              setDraftHtml(html);
              setDirty(true);
            }}
          />

          {activeDoc.attachments.length > 0 && (
            <View style={styles.attachmentsStrip}>
              <Text style={styles.attLabel}>
                Attachments: {activeDoc.attachments.map((a) => a.originalName).join(', ')}
              </Text>
            </View>
          )}
        </View>
      ) : (
        <ScrollView style={styles.listContainer} contentContainerStyle={{ paddingBottom: 32 }}>
          <View style={styles.listActions}>
            <TouchableOpacity style={styles.newDocBtn} onPress={handleCreateDoc}>
              <Text style={styles.newDocBtnText}>+ New Document</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.importBtn} onPress={handleImportFile}>
              <Text style={styles.importBtnText}>Import .txt/.md/.docx</Text>
            </TouchableOpacity>
          </View>

          <TextInput
            value={search}
            onChangeText={(q) => {
              setSearch(q);
              if (currentUser) loadDocuments(apiBaseUrl, currentUser.id, q);
            }}
            placeholder="Search documents..."
            style={styles.searchInput}
          />

          <Text style={styles.sectionHeader}>OWNED BY ME ({ownedDocs.length})</Text>
          {ownedDocs.map((doc) => (
            <TouchableOpacity
              key={doc.id}
              onPress={() => openDocument(doc.id)}
              style={styles.docCard}
            >
              <View style={styles.docCardTop}>
                <Text style={styles.docTitle} numberOfLines={1}>
                  {doc.title}
                </Text>
                <Text style={styles.ownerPill}>Owner</Text>
              </View>
              <Text style={styles.docSnippet} numberOfLines={2}>
                {doc.snippet}
              </Text>
            </TouchableOpacity>
          ))}

          <Text style={styles.sectionHeader}>SHARED WITH ME ({sharedDocs.length})</Text>
          {sharedDocs.length === 0 ? (
            <Text style={styles.emptyShared}>No shared documents yet.</Text>
          ) : (
            sharedDocs.map((doc) => (
              <TouchableOpacity
                key={doc.id}
                onPress={() => openDocument(doc.id)}
                style={styles.docCard}
              >
                <View style={styles.docCardTop}>
                  <Text style={styles.docTitle} numberOfLines={1}>
                    {doc.title}
                  </Text>
                  <Text style={styles.sharedPill}>
                    {doc.accessRole === 'edit' ? 'Can Edit' : 'View Only'}
                  </Text>
                </View>
                <Text style={styles.docSnippet} numberOfLines={1}>
                  Shared by {doc.ownerName} • {doc.snippet}
                </Text>
              </TouchableOpacity>
            ))
          )}
        </ScrollView>
      )}

      {currentUser && activeDoc && (
        <ShareSheetModal
          visible={showShareModal}
          doc={activeDoc}
          users={users}
          currentUser={currentUser}
          onClose={() => setShowShareModal(false)}
          onShare={async (targetUserId: string, permission: SharePermission) => {
            const res = await mobileApi.shareDocument(
              apiBaseUrl,
              currentUser.id,
              activeDoc.id,
              { userId: targetUserId, permission }
            );
            setActiveDoc((prev) => (prev ? { ...prev, shares: res.shares } : prev));
          }}
          onRevoke={async (targetUserId: string) => {
            const res = await mobileApi.revokeShare(
              apiBaseUrl,
              currentUser.id,
              activeDoc.id,
              targetUserId
            );
            setActiveDoc((prev) => (prev ? { ...prev, shares: res.shares } : prev));
          }}
        />
      )}

      <UserSwitchModal
        visible={showUserModal}
        users={users}
        currentUser={currentUser}
        apiBaseUrl={apiBaseUrl}
        onSaveApiBaseUrl={async (url) => {
          await AsyncStorage.setItem(STORAGE_API_KEY, url);
          setApiBaseUrl(url);
          setShowUserModal(false);
          bootstrap(url);
        }}
        onSelectUser={async (user) => {
          await AsyncStorage.setItem(STORAGE_USER_KEY, user.id);
          setCurrentUser(user);
          setActiveDoc(null);
          setShowUserModal(false);
          loadDocuments(apiBaseUrl, user.id);
        }}
        onLoginOrRegister={async (email, name) => {
          const res = await mobileApi.loginOrRegister(apiBaseUrl, email, name);
          await AsyncStorage.setItem(STORAGE_USER_KEY, res.user.id);
          await bootstrap(apiBaseUrl);
          setShowUserModal(false);
        }}
        onClose={() => setShowUserModal(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f8fafc' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f8fafc' },
  loadingText: { marginTop: 12, color: '#475569', fontSize: 14 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#ffffff',
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  brand: { fontSize: 18, fontWeight: '800', color: '#0f172a' },
  backBtn: { paddingVertical: 4, paddingRight: 12 },
  backBtnText: { fontSize: 15, fontWeight: '700', color: '#2563eb' },
  userPill: {
    backgroundColor: '#eff6ff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  userPillText: { fontSize: 13, fontWeight: '600', color: '#1d4ed8' },
  listContainer: { flex: 1, padding: 16 },
  listActions: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  newDocBtn: {
    flex: 1,
    backgroundColor: '#0f172a',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  newDocBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
  importBtn: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  importBtnText: { color: '#334155', fontWeight: '700', fontSize: 13 },
  searchInput: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 12,
  },
  sectionHeader: {
    fontSize: 11,
    fontWeight: '700',
    color: '#64748b',
    marginTop: 10,
    marginBottom: 8,
  },
  docCard: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
  },
  docCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  docTitle: { flex: 1, fontSize: 15, fontWeight: '700', color: '#0f172a' },
  ownerPill: {
    fontSize: 11,
    fontWeight: '700',
    color: '#1d4ed8',
    backgroundColor: '#dbeafe',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  sharedPill: {
    fontSize: 11,
    fontWeight: '700',
    color: '#047857',
    backgroundColor: '#d1fae5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  docSnippet: { fontSize: 13, color: '#64748b' },
  emptyShared: { fontSize: 13, color: '#94a3b8', paddingVertical: 8 },
  editorContainer: { flex: 1, padding: 12, gap: 10 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ffffff',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  titleInput: { flex: 1, fontSize: 17, fontWeight: '700', color: '#0f172a' },
  roleBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#475569',
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  actionBtn: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  actionBtnPrimary: { backgroundColor: '#2563eb', borderColor: '#2563eb' },
  actionBtnText: { fontSize: 12, fontWeight: '700', color: '#334155' },
  actionBtnTextPrimary: { color: '#ffffff' },
  deleteBtn: {
    backgroundColor: '#fef2f2',
    borderWidth: 1,
    borderColor: '#fecaca',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  deleteBtnText: { fontSize: 12, fontWeight: '700', color: '#dc2626' },
  attachmentsStrip: {
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    padding: 10,
  },
  attLabel: { fontSize: 12, color: '#475569' },
});
