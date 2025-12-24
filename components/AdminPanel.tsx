
import React, { useState, useEffect } from 'react';
import { getAllUsers, updateUserCreditsForUser, getAllActivities } from '@/services/firebaseService';
import type { UserProfile, ActivityLog } from '@/types';

interface AdminPanelProps {
    onClose: () => void;
}

const AdminPanel: React.FC<AdminPanelProps> = ({ onClose }) => {
    const [activeTab, setActiveTab] = useState<'users' | 'activities'>('users');
    
    // Users State
    const [users, setUsers] = useState<UserProfile[]>([]);
    const [loadingUsers, setLoadingUsers] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
    const [credits, setCredits] = useState<number>(0);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [feedbackMessage, setFeedbackMessage] = useState('');

    // Activities State
    const [activities, setActivities] = useState<ActivityLog[]>([]);
    const [loadingActivities, setLoadingActivities] = useState(false);

    const fetchUsers = async () => {
        setLoadingUsers(true);
        try {
            const userList = await getAllUsers();
            setUsers(userList.sort((a, b) => a.email.localeCompare(b.email)));
        } catch (error) {
            console.error("Failed to fetch users:", error);
        } finally {
            setLoadingUsers(false);
        }
    };

    const fetchActivities = async () => {
        setLoadingActivities(true);
        try {
            const logs = await getAllActivities(100); // Last 100
            setActivities(logs);
        } catch (error) {
            console.error("Failed to fetch activities:", error);
        } finally {
            setLoadingActivities(false);
        }
    };

    useEffect(() => {
        if (activeTab === 'users') {
            fetchUsers();
        } else {
            fetchActivities();
        }
    }, [activeTab]);
    
    const handleCreditChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setCredits(parseInt(e.target.value, 10) || 0);
    };

    const handleUpdateCredits = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUser || credits === 0) return;
        
        setIsSubmitting(true);
        setFeedbackMessage('');
        try {
            await updateUserCreditsForUser(selectedUser.uid, credits);
            setFeedbackMessage(`Successfully updated credits for ${selectedUser.email}.`);
            
            // Optimistically update local state
            setUsers(prevUsers => prevUsers.map(u => 
                u.uid === selectedUser.uid ? { ...u, credits: u.credits + credits } : u
            ));

            setSelectedUser(null);
            setCredits(0);
        } catch (error) {
            console.error("Failed to update credits:", error);
            setFeedbackMessage('An error occurred.');
        } finally {
            setIsSubmitting(false);
            setTimeout(() => setFeedbackMessage(''), 3000);
        }
    };

    const filteredUsers = users.filter(user =>
        user.email.toLowerCase().includes(searchTerm.toLowerCase())
    );

    const formatDate = (timestamp: any) => {
        if (!timestamp) return 'N/A';
        if (timestamp.toDate) return timestamp.toDate().toLocaleString();
        return new Date(timestamp).toLocaleString();
    };

    const getActionColor = (action: string) => {
        if (action.includes('ANALYSIS')) return 'text-cyan-400';
        if (action.includes('CREDIT')) return 'text-yellow-400';
        if (action.includes('SIGN') || action === 'LOGIN') return 'text-green-400';
        return 'text-slate-300';
    };

    return (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-md z-50 flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700 rounded-lg shadow-2xl w-full max-w-5xl h-[90vh] flex flex-col animate-scaleIn overflow-hidden">
                <div className="flex items-center justify-between p-4 border-b border-slate-700 bg-slate-800/50">
                    <div className="flex items-center gap-4">
                        <h2 className="text-xl font-bold text-white mr-4">Admin Panel</h2>
                        <div className="flex gap-2">
                            <button 
                                onClick={() => setActiveTab('users')} 
                                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === 'users' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                            >
                                User Management
                            </button>
                            <button 
                                onClick={() => setActiveTab('activities')} 
                                className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${activeTab === 'activities' ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:bg-slate-800 hover:text-white'}`}
                            >
                                Activity Log
                            </button>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 text-slate-400 hover:text-white transition-colors">
                        <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>

                {activeTab === 'users' ? (
                    <div className="flex-grow flex p-4 gap-4 overflow-hidden">
                        {/* User List */}
                        <div className="w-1/2 flex flex-col border-r border-slate-800 pr-4">
                            <input
                                type="text"
                                placeholder="Search users by email..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 mb-4 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                            />
                             <div className="flex-grow overflow-y-auto">
                                {loadingUsers ? (
                                    <div className="flex justify-center p-4"><div className="w-6 h-6 border-2 border-cyan-500 border-t-transparent rounded-full animate-spin"></div></div>
                                ) : (
                                    <ul className="space-y-2">
                                        {filteredUsers.map(user => (
                                            <li key={user.uid}>
                                                <button
                                                    onClick={() => setSelectedUser(user)}
                                                    className={`w-full text-left p-3 rounded-md transition-colors ${selectedUser?.uid === user.uid ? 'bg-cyan-900/50 border border-cyan-900' : 'hover:bg-slate-800 border border-transparent'}`}
                                                >
                                                    <p className="font-medium text-white">{user.email}</p>
                                                    <p className="text-sm text-slate-400">Credits: {user.credits}</p>
                                                </button>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                        </div>

                        {/* Credit Management */}
                        <div className="w-1/2">
                            {selectedUser ? (
                                <div className="p-6 bg-slate-800/50 border border-slate-700 rounded-lg h-full flex flex-col">
                                    <h3 className="text-lg font-semibold text-white mb-4">Manage User Credits</h3>
                                    <div className="bg-slate-900 p-4 rounded-md mb-6 border border-slate-800">
                                        <p className="text-slate-400 text-sm mb-1">Selected User</p>
                                        <p className="text-lg font-bold text-white">{selectedUser.email}</p>
                                        <div className="mt-2 flex items-center gap-2">
                                            <span className="text-slate-400 text-sm">Current Balance:</span>
                                            <span className="text-cyan-400 font-bold">{selectedUser.credits}</span>
                                        </div>
                                    </div>
                                    
                                    <form onSubmit={handleUpdateCredits} className="mt-auto space-y-4">
                                         <div>
                                            <label htmlFor="credits" className="block text-sm font-medium text-slate-400 mb-2">Adjustment Amount</label>
                                            <div className="relative">
                                                <input
                                                    type="number"
                                                    id="credits"
                                                    value={credits}
                                                    onChange={handleCreditChange}
                                                    className="w-full bg-slate-900 border border-slate-700 rounded-md px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500"
                                                    placeholder="0"
                                                />
                                            </div>
                                            <p className="text-xs text-slate-500 mt-2">Positive to add, negative to remove.</p>
                                        </div>

                                        <button
                                            type="submit"
                                            disabled={isSubmitting || credits === 0}
                                            className="w-full px-4 py-3 bg-cyan-600 text-white font-semibold rounded-md hover:bg-cyan-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-lg"
                                        >
                                            {isSubmitting ? 'Updating...' : 'Update Credits'}
                                        </button>
                                        {feedbackMessage && <p className={`text-sm text-center mt-2 ${feedbackMessage.includes('Success') ? 'text-green-400' : 'text-red-400'}`}>{feedbackMessage}</p>}
                                    </form>
                                </div>
                            ) : (
                                <div className="flex flex-col items-center justify-center h-full text-slate-500 bg-slate-800/20 rounded-lg border border-slate-800 border-dashed">
                                    <svg xmlns="http://www.w3.org/2000/svg" className="h-12 w-12 mb-2 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                                    <p>Select a user to manage details.</p>
                                </div>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex-grow overflow-hidden flex flex-col">
                        <div className="overflow-y-auto flex-grow p-4">
                            {loadingActivities ? (
                                <div className="flex justify-center p-12"><div className="w-8 h-8 border-4 border-cyan-500 border-t-transparent rounded-full animate-spin"></div></div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="border-b border-slate-700 text-slate-400 text-sm">
                                                <th className="p-3 font-medium">Date</th>
                                                <th className="p-3 font-medium">User</th>
                                                <th className="p-3 font-medium">Action</th>
                                                <th className="p-3 font-medium">Details</th>
                                            </tr>
                                        </thead>
                                        <tbody className="text-sm">
                                            {activities.length > 0 ? (
                                                activities.map(log => (
                                                    <tr key={log.id} className="border-b border-slate-800 hover:bg-slate-800/30 transition-colors">
                                                        <td className="p-3 text-slate-400 whitespace-nowrap">{formatDate(log.timestamp)}</td>
                                                        <td className="p-3 text-white">{log.email}</td>
                                                        <td className={`p-3 font-medium ${getActionColor(log.action)}`}>{log.action}</td>
                                                        <td className="p-3 text-slate-300 max-w-xs truncate" title={log.details}>{log.details}</td>
                                                    </tr>
                                                ))
                                            ) : (
                                                <tr>
                                                    <td colSpan={4} className="p-8 text-center text-slate-500">No activity logs found.</td>
                                                </tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminPanel;
