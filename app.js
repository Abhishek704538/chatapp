import { auth, db, storage } from './firebase-config.js';
import { 
    signInWithEmailAndPassword, 
    createUserWithEmailAndPassword, 
    onAuthStateChanged,
    signOut
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { 
    collection, 
    addDoc, 
    onSnapshot, 
    query, 
    where, 
    orderBy, 
    serverTimestamp,
    doc,
    setDoc,
    updateDoc
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { 
    ref, 
    uploadBytes, 
    getDownloadURL 
} from "https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js";

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const signupForm = document.getElementById('signup-form');
    const showSignup = document.getElementById('show-signup');
    const showLogin = document.getElementById('show-login');
    const authTitle = document.getElementById('auth-title');
    const authSubtitle = document.getElementById('auth-subtitle');

    let unsubscribeMessages = null;
    let unsubscribeTyping = null;
    let unsubscribeStatus = null;
    let activeChatId = null;
    let typingTimeout = null;

    // Persistence: Check User State
    onAuthStateChanged(auth, (user) => {
        if (user) {
            updateUserStatus('online');
            showApp();
        } else {
            showAuth();
        }
    });

    // Update Online/Offline Status
    async function updateUserStatus(status) {
        if (!auth.currentUser) return;
        const userRef = doc(db, 'users', auth.currentUser.uid);
        await setDoc(userRef, {
            status: status,
            lastSeen: serverTimestamp()
        }, { merge: true });
    }

    // Handle Tab Close/Hide for Offline Status
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            updateUserStatus('offline');
        } else {
            updateUserStatus('online');
        }
    });

    // Switch to Signup
    showSignup.addEventListener('click', (e) => {
        e.preventDefault();
        loginForm.classList.add('hidden');
        signupForm.classList.remove('hidden');
        authTitle.textContent = 'Create Account';
        authSubtitle.textContent = 'Join us and start connecting today';
    });

    // Switch to Login
    showLogin.addEventListener('click', (e) => {
        e.preventDefault();
        signupForm.classList.add('hidden');
        loginForm.classList.remove('hidden');
        authTitle.textContent = 'Welcome Back';
        authSubtitle.textContent = 'Please enter your details to continue';
    });

    // Handle Login Submit
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value;
        const pass = document.getElementById('login-password').value;
        const btn = document.getElementById('login-btn');
        const btnText = btn.querySelector('.btn-text');
        const loader = btn.querySelector('.loader');

        if (!validateEmail(email)) {
            showError('login-email', 'Please enter a valid email');
            return;
        }

        setLoading(btn, btnText, loader, true);

        try {
            await signInWithEmailAndPassword(auth, email, pass);
        } catch (error) {
            alert(error.message);
        } finally {
            setLoading(btn, btnText, loader, false);
        }
    });

    // Handle Signup Submit
    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('signup-email').value;
        const pass = document.getElementById('signup-password').value;
        const btn = document.getElementById('signup-btn');
        const btnText = btn.querySelector('.btn-text');
        const loader = btn.querySelector('.loader');

        setLoading(btn, btnText, loader, true);

        try {
            await createUserWithEmailAndPassword(auth, email, pass);
        } catch (error) {
            alert(error.message);
        } finally {
            setLoading(btn, btnText, loader, false);
        }
    });

    function showApp() {
        document.querySelector('.auth-container').classList.add('hidden');
        const appContainer = document.getElementById('main-app');
        appContainer.classList.remove('hidden');
        renderChats();
    }

    function showAuth() {
        document.querySelector('.auth-container').classList.remove('hidden');
        document.getElementById('main-app').classList.add('hidden');
        document.getElementById('chat-view').classList.add('hidden');
    }

    const dummyChats = [
        { id: 'SarahID', name: 'Sarah Wilson', avatar: 'avatar1.png' },
        { id: 'JohnID', name: 'John Miller', avatar: 'avatar2.png' },
        { id: 'DesignID', name: 'Design Team', avatar: 'https://ui-avatars.com/api/?name=Design+Team&background=25D366&color=fff' }
    ];

    function renderChats() {
        const chatList = document.getElementById('chat-list');
        chatList.innerHTML = dummyChats.map(chat => `
            <div class="chat-item" onclick="openChat('${chat.id}')">
                <div class="avatar-container">
                    <img src="${chat.avatar}" alt="${chat.name}" class="avatar">
                    <div class="status-dot" id="status-${chat.id}"></div>
                </div>
                <div class="chat-info">
                    <div class="chat-top">
                        <span class="chat-name">${chat.name}</span>
                    </div>
                </div>
            </div>
        `).join('');

        dummyChats.forEach(chat => listenToStatus(chat.id));
    }

    function listenToStatus(userId) {
        onSnapshot(doc(db, 'users', userId), (doc) => {
            const dot = document.getElementById(`status-${userId}`);
            if (dot && doc.exists()) {
                dot.style.background = doc.data().status === 'online' ? '#25D366' : '#ccc';
            }
        });
    }

    window.openChat = (id) => {
        const chat = dummyChats.find(c => c.id === id);
        if (!chat) return;

        document.getElementById('main-app').classList.add('hidden');
        const chatView = document.getElementById('chat-view');
        chatView.classList.remove('hidden');

        document.getElementById('chat-header-name').textContent = chat.name;
        document.getElementById('chat-header-avatar').src = chat.avatar;

        startMessageListener(id);
        startTypingListener(id);
        startStatusListener(id);
    };

    function startStatusListener(userId) {
        if (unsubscribeStatus) unsubscribeStatus();
        unsubscribeStatus = onSnapshot(doc(db, 'users', userId), (docSnap) => {
            const statusEl = document.getElementById('chat-header-status');
            if (docSnap.exists()) {
                const data = docSnap.data();
                statusEl.textContent = data.status === 'online' ? 'online' : `last seen ${formatLastSeen(data.lastSeen)}`;
            }
        });
    }

    function startTypingListener(receiverId) {
        if (unsubscribeTyping) unsubscribeTyping();
        unsubscribeTyping = onSnapshot(doc(db, 'typing', receiverId), (docSnap) => {
            const indicator = document.getElementById('typing-indicator');
            const status = document.getElementById('chat-header-status');
            if (docSnap.exists() && docSnap.data()[auth.currentUser.uid]) {
                indicator.classList.remove('hidden');
                status.classList.add('hidden');
            } else {
                indicator.classList.add('hidden');
                status.classList.remove('hidden');
            }
        });
    }

    function startMessageListener(receiverId) {
        activeChatId = receiverId;
        const senderId = auth.currentUser.uid;
        const messageArea = document.getElementById('message-area');
        
        if (unsubscribeMessages) unsubscribeMessages();

        const q = query(collection(db, "messages"), orderBy("timestamp", "asc"));

        unsubscribeMessages = onSnapshot(q, (snapshot) => {
            const messages = [];
            snapshot.forEach((docSnap) => {
                const data = docSnap.data();
                if ((data.senderId === senderId && data.receiverId === receiverId) ||
                    (data.senderId === receiverId && data.receiverId === senderId)) {
                    messages.push({ ...data, id: docSnap.id });
                    
                    if (data.senderId === receiverId && data.status !== 'seen') {
                        updateDoc(docSnap.ref, { status: 'seen' });
                    }
                }
            });

            messageArea.innerHTML = messages.map(msg => `
                <div class="msg-wrapper ${msg.senderId === senderId ? 'sent' : 'received'}">
                    <div class="bubble ${msg.type === 'image' ? 'image-bubble' : ''}">
                        ${msg.type === 'image' ? `<img src="${msg.imageUrl}" alt="Image">` : msg.text}
                        <span class="bubble-time ${msg.type === 'image' ? 'img-time' : ''}">
                            ${formatDate(msg.timestamp?.toDate())}
                            ${msg.senderId === senderId ? `<span class="tick ${msg.status === 'seen' ? 'seen' : 'delivered'}">${getTickIcon()}</span>` : ''}
                        </span>
                    </div>
                </div>
            `).join('');

            scrollToBottom();
        });
    }

    function getTickIcon() {
        return `<svg viewBox="0 0 24 24" width="16" height="16"><path fill="currentColor" d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10 10-4.5 10-10S17.5 2 12 2zm-1.1 14.9l-3.3-3.3c-.4-.4-.4-1 0-1.4s1-.4 1.4 0l1.9 1.9 4.7-4.7c.4-.4 1-.4 1.4 0s.4 1 0 1.4l-5.4 5.4c-.4.4-1 .4-1.4.7z"/></svg>`;
    }

    const backToList = document.getElementById('back-to-list');
    backToList.addEventListener('click', () => {
        if (unsubscribeMessages) unsubscribeMessages();
        if (unsubscribeTyping) unsubscribeTyping();
        if (unsubscribeStatus) unsubscribeStatus();
        document.getElementById('chat-view').classList.add('hidden');
        document.getElementById('main-app').classList.remove('hidden');
    });

    const sendBtn = document.getElementById('send-btn');
    const messageInput = document.getElementById('message-input');
    const attachBtn = document.getElementById('attach-btn');
    const imageInput = document.getElementById('image-input');

    messageInput.addEventListener('input', () => {
        if (!activeChatId) return;
        setTyping(true);
        clearTimeout(typingTimeout);
        typingTimeout = setTimeout(() => setTyping(false), 2000);
    });

    async function setTyping(isTyping) {
        if (!activeChatId || !auth.currentUser) return;
        const typingRef = doc(db, 'typing', auth.currentUser.uid);
        await setDoc(typingRef, { [activeChatId]: isTyping }, { merge: true });
    }

    async function sendMessage(type = 'text', content = null) {
        const text = content || messageInput.value.trim();
        if (!text || !activeChatId || !auth.currentUser) return;

        const senderId = auth.currentUser.uid;
        const receiverId = activeChatId;

        if (type === 'text') messageInput.value = '';

        try {
            await addDoc(collection(db, "messages"), {
                senderId,
                receiverId,
                text: type === 'text' ? text : '',
                imageUrl: type === 'image' ? text : '',
                type,
                status: 'sent',
                timestamp: serverTimestamp()
            });
            setTyping(false);
        } catch (error) {
            console.error("Error sending message:", error);
        }
    }

    attachBtn.addEventListener('click', () => imageInput.click());
    imageInput.addEventListener('change', async (e) => {
        const file = e.target.files[0];
        if (!file || !activeChatId) return;

        const storageRef = ref(storage, `chats/${activeChatId}/${Date.now()}_${file.name}`);
        try {
            const snapshot = await uploadBytes(storageRef, file);
            const url = await getDownloadURL(snapshot.ref);
            await sendMessage('image', url);
        } catch (error) {
            alert("Upload failed. Ensure Storage is enabled.");
        }
    });

    sendBtn.addEventListener('click', () => sendMessage());
    messageInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') sendMessage();
    });

    function scrollToBottom() {
        const messageArea = document.getElementById('message-area');
        messageArea.scrollTop = messageArea.scrollHeight;
    }

    function formatDate(date) {
        if (!date) return '...';
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function formatLastSeen(timestamp) {
        if (!timestamp) return 'long ago';
        const date = timestamp.toDate();
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function validateEmail(email) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    }

    function setLoading(btn, text, loader, isLoading) {
        if (isLoading) {
            btn.disabled = true;
            text.style.opacity = '0';
            loader.classList.remove('hidden');
        } else {
            btn.disabled = false;
            text.style.opacity = '1';
            loader.classList.add('hidden');
        }
    }

    const logoutBtn = document.getElementById('logout-btn');
    logoutBtn.addEventListener('click', async () => {
        try {
            await updateUserStatus('offline');
            await signOut(auth);
        } catch (error) {
            console.error("Logout error:", error);
        }
    });

    function showError(inputId, message) {
        const input = document.getElementById(inputId);
        const error = input.nextElementSibling;
        error.textContent = message;
        input.style.borderColor = 'var(--error-color)';
        setTimeout(() => {
            error.textContent = '';
            input.style.borderColor = 'var(--input-border)';
        }, 3000);
    }
});

