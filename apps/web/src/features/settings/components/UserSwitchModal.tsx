import { useInterfaceLanguage } from '../../../app/providers/InterfaceLanguageProvider';
import { Fragment, useEffect } from 'react';
import { Dialog, Transition } from '@headlessui/react';
import { XMarkIcon, PlusIcon } from '@heroicons/react/24/outline';
import { ButtonLoadingSpinner } from '../../connections/components/ButtonLoadingSpinner';
import { ProfileRow } from './ProfileRow';
import { useUserSwitchLogic } from '../hooks/useUserSwitchLogic';
import { useUser, useAllUsers } from '../../../app/providers/UserProvider';
import { useCloseOnBack } from '../../../shared/hooks/useCloseOnBack';
import { OverlayTransitionChild } from '../../../shared/components/OverlayTransitionChild';

interface UserSwitchModalProps {
  open: boolean;
  onClose: () => void;
  onAddNewUser: () => void;
  onImportProfile: () => void;
}

export function UserSwitchModal({
  open,
  onClose,
  onAddNewUser,
  onImportProfile,
}: UserSwitchModalProps) {
  const { t } = useInterfaceLanguage();
  const currentUser = useUser();
  const allUsers = useAllUsers();
  const {
    selectedUserId,
    isSwitching,
    handleUserSelect,
    handleSwitchClick,
    resetSelection,
  } = useUserSwitchLogic(onClose);
  useCloseOnBack(open, onClose);

  useEffect(() => {
    if (open) {
      resetSelection();
    }
  }, [open, resetSelection]);

  const userListContent = (
    <>
      <div className="space-y-4">
        {allUsers.map((user) => {
          const userId = user.get('id');
          const isSelected = userId === selectedUserId;

          return (
            <ProfileRow
              key={userId}
              user={user}
              isSelected={isSelected}
              isCurrent={userId === currentUser.id}
              canDelete={allUsers.length > 1}
              onSelect={() => handleUserSelect(userId)}
            />
          );
        })}

        <button
          type="button"
          onClick={onAddNewUser}
          className="flex min-h-11 w-full items-center justify-center gap-x-2 rounded-lg border border-primary-200 bg-primary-50 px-3 py-3 text-primary-800 transition-colors hover:bg-primary-100"
        >
          <PlusIcon className="h-5 w-5" />
          <span className="text-sm font-semibold">{t('Add a person')}</span>
        </button>
        <button
          type="button"
          onClick={onImportProfile}
          className="flex min-h-11 w-full items-center justify-center rounded-lg border border-gray-300 px-3 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
        >
          {t('Import a profile from a file')}
        </button>
      </div>

      <div className="mt-6">
        <button
          onClick={handleSwitchClick}
          disabled={selectedUserId === currentUser.id || isSwitching}
          className={`w-full flex justify-center py-3 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white ${
            selectedUserId === currentUser.id
              ? 'bg-gray-400 cursor-not-allowed'
              : 'bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500'
          }`}
        >
          {isSwitching ? <ButtonLoadingSpinner /> : t('Switch')}
        </button>
      </div>
    </>
  );

  return (
    <Transition.Root show={open} as={Fragment}>
      <Dialog as="div" className="relative z-dialog" onClose={onClose}>
        <OverlayTransitionChild
          as={Fragment}
          enter="ease-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-200"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-gray-500 bg-opacity-50 transition-opacity" />
        </OverlayTransitionChild>

        <div className="fixed inset-0 z-10 overflow-y-auto">
          <div className="flex min-h-full items-center justify-center p-4 text-center">
            <OverlayTransitionChild
              as={Fragment}
              enter="ease-out duration-300"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-200"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <Dialog.Panel className="relative transform overflow-hidden rounded-lg bg-white text-start shadow-xl transition-all sm:my-8 sm:w-full sm:max-w-md">
                <div className="bg-white px-4 pb-4 pt-5 sm:p-6">
                  <div className="absolute end-0 top-0 pe-4 pt-4">
                    <button
                      type="button"
                      className="rounded-md text-gray-400 hover:text-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
                      onClick={onClose}
                    >
                      <span className="sr-only">Close</span>
                      <XMarkIcon className="h-6 w-6" aria-hidden="true" />
                    </button>
                  </div>
                  <div>
                    <Dialog.Title
                      as="h3"
                      className="text-lg font-medium leading-6 text-gray-900 mb-4"
                    >
                      Switch user
                    </Dialog.Title>
                    <div className="mt-4 max-h-96 overflow-y-auto">
                      {userListContent}
                    </div>
                  </div>
                </div>
              </Dialog.Panel>
            </OverlayTransitionChild>
          </div>
        </div>
      </Dialog>
    </Transition.Root>
  );
}
